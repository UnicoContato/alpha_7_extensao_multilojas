import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { Store as StoreIcon } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { clearProductCache } from "@/cache/productCache";
import { resetServiceState } from "@/services/googleSheetsService"; // 👈 Importante
import axios from "axios";

interface LojaApi {
  id: string | number;
  nome: string;
}

export function StoreSelection() {
  const { selectStore } = useStore();
  const navigate = useNavigate();

  const [stores, setStores] = useState<LojaApi[]>([]);
  const [selectedId, setSelectedId] = useState<string>(""); 
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadStores() {
      try {
        const response = await axios.get("http://145.223.27.100:4450/unidades");
        const data: LojaApi[] = response.data.data ?? [];

        if (!isMounted) return;

        setStores(data);
        if (data.length > 0) {
             // Garante que o ID inicial seja string para o select funcionar
             setSelectedId(String(data[0].id));
        }
      } catch (err) {
        console.error("Erro ao carregar lojas", err);
        if (!isMounted) return;
        setStores([]);
      } finally {
        if (!isMounted) return;
        setLoading(false);
      }
    }

    loadStores();
    return () => {
      isMounted = false;
    };
  }, []);

  async function handleStoreSelect() {
    // Procura a loja ignorando tipagem (string vs number)
    const store = stores.find((s) => String(s.id) === String(selectedId));
    if (!store) return;

    setLoading(true);

    try {
        console.log("🔄 Trocando de loja...");
        
        // 1. Apaga o banco de dados local (IndexedDB)
        // Isso garante que não sobrem produtos da loja antiga
        await clearProductCache();

        // 2. Reseta a memória do serviço (Variáveis globais)
        // Isso força o googleSheetsService a baixar dados novos na próxima tela
        resetServiceState(); 

        // 3. Atualiza o contexto da aplicação
        selectStore({ id: String(store.id), name: store.nome });
        
        // 4. Navega para a tela principal
        // O BudgetForm vai detectar o cache vazio e puxar tudo de novo
        navigate("/");
        
    } catch (error) {
        console.error("Erro ao processar troca de loja:", error);
    } finally {
        setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen text-white">
        Carregando...
      </div>
    );
  }

  if (stores.length === 0) {
    return (
      <div className="flex items-center justify-center h-screen text-white">
        Nenhuma loja encontrada.
      </div>
    );
  }

  return (
    <div className="flex w-full min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 p-8 space-y-6">
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-zinc-700 p-4 rounded-full">
              <StoreIcon className="w-10 h-10 text-blue-400" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            Escolha uma loja
          </h1>
        </div>

        <select
          className="w-full p-3 rounded-md bg-zinc-300 text-zinc-800 outline-none cursor-pointer"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {stores.map((store) => (
            <option key={store.id} value={String(store.id)}>
              {store.nome}
            </option>
          ))}
        </select>

        <Button
          className="w-full mt-4"
          onClick={handleStoreSelect}
          disabled={!selectedId}
        >
          Selecionar
        </Button>
      </div>
    </div>
  );
}