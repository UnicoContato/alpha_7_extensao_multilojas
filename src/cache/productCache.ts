import { openDB, deleteDB, type IDBPDatabase } from 'idb';
import type { ProductInfo } from '@/services/googleSheetsService';

const DB_NAME = 'product-database';
const STORE_NAME = 'products';
const DB_VERSION = 2; 

async function initDB(): Promise<IDBPDatabase> {
  try {
    return await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Se já existia uma versão antiga, apaga a store para recriar limpa
        if (db.objectStoreNames.contains(STORE_NAME)) {
          db.deleteObjectStore(STORE_NAME);
        }
        
        // Cria a nova store com a chave correta 'o_id'
        db.createObjectStore(STORE_NAME, { keyPath: 'o_id' });
      },
    });
  } catch (error) {
    console.error("Banco de dados corrompido. Resetando...", error);
    // Em caso de emergência, deleta tudo e tenta de novo
    await deleteDB(DB_NAME);
    return openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore(STORE_NAME, { keyPath: 'o_id' });
      },
    });
  }
}

export async function isCacheEmpty(): Promise<boolean> {
  try {
    const db = await initDB();
    const count = await db.count(STORE_NAME);
    return count === 0;
  } catch (e) {
    return true;
  }
}

export async function saveProductsToCache(products: ProductInfo[]): Promise<void> {
  const db = await initDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  
  // Filtra produtos sem ID para evitar o erro "key path did not yield a value"
  const validProducts = products.filter(p => p.o_id !== undefined && p.o_id !== null);
  
  await Promise.all(validProducts.map(product => tx.store.put(product)));
  await tx.done;
}

export async function getProductsFromCache(): Promise<ProductInfo[]> {
  const db = await initDB();
  return db.getAll(STORE_NAME);
}

export async function clearProductCache(): Promise<void> {
  // Deleta o banco inteiro para garantir que a troca de loja seja limpa
  await deleteDB(DB_NAME);
  console.log('Cache de produtos deletado com sucesso.');
}