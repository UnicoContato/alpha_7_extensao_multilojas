import {
  createContext,
  useState,
  useContext,
  useMemo,
  type ReactNode,
  useEffect,
} from "react";

export interface Store {
  id: string;
  name: string;
}

interface StoreContextData {
  store: Store | null;
  selectStore: (store: Store) => void;
}

interface StoreProviderProps {
  children: ReactNode;
}

export const StoreContext = createContext<StoreContextData | undefined>(
  undefined,
);

export function StoreProvider({ children }: StoreProviderProps) {
  const [store, setStore] = useState<Store | null>(null);

  // 🔹 restaurar do localStorage
  useEffect(() => {
    const saved = localStorage.getItem("selectedStore");
    if (saved) {
      setStore(JSON.parse(saved));
    }
  }, []);

  const selectStore = (newStore: Store) => {
    setStore(newStore);
    localStorage.setItem("selectedStore", JSON.stringify(newStore));
  };

  const value = useMemo(() => ({ store, selectStore }), [store]);

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within a StoreProvider");
  return ctx;
}
