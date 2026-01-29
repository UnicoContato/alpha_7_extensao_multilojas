import axios from 'axios';
import { buildPedidoQuery, buildItensQuery } from './queryBuilder';
import { fetchCodPedido } from './middleware';
import { eventBus } from '@/lib/event-bus';
import {
  getProductsFromCache,
  isCacheEmpty,
  saveProductsToCache,
  clearProductCache
} from '@/cache/productCache';

export interface ProductInfo {
  o_id: number;
  o_descricao: string;
  o_precovenda: number;
  o_precopromocional: number;
  o_codigobarras: string;
  o_estoque: number;
}

export interface Budget {
  o_descricao: string;
  o_id: number;
  quantity: number;
  o_precovenda: number;
  o_precopromocional: number;
  discount: number;
  total: number;
  hasDelivery: boolean;
  cep?: string;
  neighborhood?: string;
  street?: string;
  number?: string;
  city?: string;
  state?: string;
  clientName: string;
  chatId: number;
  paymentMethod: string;
  taxEntrega?: string;
  cpfClient: string;
}

// --- VARIÁVEIS DE ESTADO GLOBAL ---
let initialSyncPromise: Promise<ProductInfo[]> | null = null;
let activeSyncPromise: Promise<ProductInfo[]> | null = null;
let lastRevalidationTimestamp: number | null = null;
const REVALIDATION_INTERVAL = 1000 * 60 * 30; // 30 minutos

// ✅ NOVA FUNÇÃO: Reseta a memória para permitir troca de loja
export function resetServiceState() {
  initialSyncPromise = null;
  activeSyncPromise = null;
  lastRevalidationTimestamp = null;
  console.log("♻️ Memória do serviço de produtos reiniciada.");
}

export async function fetchSheetData(): Promise<ProductInfo[]> {
  try {
    const savedStore = localStorage.getItem('selectedStore');
    if (!savedStore) return [];

    const store = JSON.parse(savedStore);
    const baseUrl = `http://145.223.27.100:4450/produtos/${store.id}`;
    
    // 1. Busca a Primeira Página (para saber o total)
    // Pedimos 1000 por vez (ajuste seu backend conforme passo 1)
    console.log(`🚀 Iniciando download do catálogo...`);
    const limit = 1000; 
    
    const responsePage1 = await axios.get(`${baseUrl}?page=1&limit=${limit}`, { timeout: 15000 });
    const { totalPages, data: dataPage1 } = responsePage1.data;

    let todosProdutos = [...dataPage1];

    console.log(`📦 Página 1 recebida. Total de páginas: ${totalPages}`);

    // 2. Se houver mais páginas, busca todas em PARALELO (muito rápido)
    if (totalPages > 1) {
       const promessasRestantes = [];
       
       for (let page = 2; page <= totalPages; page++) {
          promessasRestantes.push(
             axios.get(`${baseUrl}?page=${page}&limit=${limit}`)
                  .then(res => res.data.data) // Pega apenas o array de dados
                  .catch(err => {
                      console.error(`Erro na página ${page}`, err);
                      return []; // Retorna vazio se uma página falhar para não quebrar tudo
                  })
          );
       }

       const resultadosRestantes = await Promise.all(promessasRestantes);
       
       // Junta tudo num array só
       resultadosRestantes.forEach(pageData => {
           todosProdutos = todosProdutos.concat(pageData);
       });
    }

    // 3. Mapeamento e Limpeza (igual ao anterior)
    const produtosMapeados = todosProdutos.map((item: any) => ({
      o_id: Number(item.produto_id || item.id),
      o_descricao: item.produto || item.descricao || "Produto sem nome",
      o_precovenda: Number(item.preco_venda || 0),
      o_precopromocional: Number(item.preco_final || item.preco_venda || 0), 
      o_codigobarras: '', 
      o_estoque: Number(item.quantidade || 0),
    })).filter((p: any) => p.o_id && !isNaN(p.o_id));

    console.log(`✅ Catálogo completo: ${produtosMapeados.length} produtos baixados.`);
    return produtosMapeados;

  } catch (error) {
    console.error('❌ Erro na sincronização:', error);
    return [];
  }
}

export async function forceSync() {
  // Evita múltiplas chamadas simultâneas
  if (activeSyncPromise) return activeSyncPromise;

  eventBus.emit('loading:status', 'Buscando dados na API...');
  
  activeSyncPromise = (async () => {
    try {
      const products = await fetchSheetData();

      if (products.length > 0) {
        try {
            eventBus.emit('loading:status', 'Gravando cache local...');
            // Tenta limpar o cache antigo antes de salvar o novo
            await clearProductCache().catch(() => {}); 
            await saveProductsToCache(products);
            console.log("✅ Cache offline atualizado.");
        } catch (cacheError) {
            console.warn("⚠️ Falha ao salvar no cache (usando RAM):", cacheError);
        }
        eventBus.emit('loading:status', 'Sincronização concluída!');
      }
      return products;
    } finally {
      // Libera a trava quando terminar
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

export async function getProducts(forceBypassCache = false): Promise<ProductInfo[]> {
  // 1. Se forçar, ignora cache e memória
  if (forceBypassCache) return forceSync();
  
  // 2. Se já tem dados na memória (da loja atual), retorna eles
  if (initialSyncPromise) return initialSyncPromise;

  // 3. Verifica se o cache físico (IndexedDB) tem dados
  const cacheIsEmpty = await isCacheEmpty();
  if (cacheIsEmpty) {
    // Cache vazio? Busca da API
    initialSyncPromise = forceSync();
    return initialSyncPromise;
  }

  // 4. Revalidação silenciosa em background (se o cache for velho)
  const now = Date.now();
  if (!lastRevalidationTimestamp) {
    lastRevalidationTimestamp = now;
  }
  const shouldRevalidate = now - lastRevalidationTimestamp > REVALIDATION_INTERVAL;

  if (shouldRevalidate && navigator.onLine) {
    lastRevalidationTimestamp = now;
    forceSync().catch((e) => console.error('Erro revalidação:', e));
  }

  return getProductsFromCache();
}

export async function sendToGoogleSheets(
  budgetItems: Budget[],
  isTestMode: boolean = false,
) {
  if (!budgetItems.length) {
    throw new Error('Lista de itens do orçamento está vazia.');
  }

  const primeiroItem = budgetItems[0];

  const valorTotal = budgetItems.reduce((total, item) => {
    const desconto = item.discount / 100 || 0;
    const subtotal =
      (item.o_precopromocional || item.o_precovenda) * item.quantity;
    const subtotalComDesconto = subtotal * (1 - desconto);
    return total + subtotalComDesconto;
  }, 0);

  if (isTestMode) {
    console.log('📦 Simulação de envio.');
    return { pedido: 'Simulação', itens: 'Simulação' };
  }

  const MAX_RETRIES = 3; 
  let idPedidoGerado = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { idCodigoPedido } = await fetchCodPedido();
      if (!idCodigoPedido) throw new Error('Falha ao gerar código do pedido.');

      const queryPedido = buildPedidoQuery(primeiroItem, valorTotal, idCodigoPedido);

      const responsePedido = await axios.post(
        `http://unicocontato.tech:12537/executaQuery`,
        { dbName: `${import.meta.env.VITE_DB_NAME}`, query: queryPedido },
        { headers: { 'x-api-key': `${import.meta.env.VITE_CLIENT_TOKEN}` } },
      );

      idPedidoGerado = responsePedido.data.data[0].i_codigointegracao;
      console.log(`✅ Pedido criado: ${idPedidoGerado}`);
      break;
    } catch (error: any) {
      const isDuplicate = error.response?.data?.error?.includes('duplicate key');
      if (isDuplicate && attempt < MAX_RETRIES) {
        console.warn(`⚠️ Conflito de ID (Tentativa ${attempt}). Retentando...`);
      } else {
        throw new Error('Falha ao criar pedido na API.');
      }
    }
  }

  if (!idPedidoGerado) throw new Error('ID do pedido não gerado.');

  const queryItens = buildItensQuery(budgetItems, idPedidoGerado);

  await axios.post(
    `http://unicocontato.tech:12537/executaQuery`,
    { dbName: `${import.meta.env.VITE_DB_NAME}`, query: queryItens },
    { headers: { 'x-api-key': `${import.meta.env.VITE_CLIENT_TOKEN}` } },
  );

  return { pedido: 'Sucesso', itens: 'Sucesso' };
}