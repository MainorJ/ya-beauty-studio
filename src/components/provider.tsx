"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { PublicData } from "@/lib/types";
export async function api<T = unknown>(
  url: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(`/api/${url}`, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(data.error || "No pudimos completar la operación.");
  return data;
}
export const command = <T = unknown,>(action: string, data: unknown) =>
  api<T>("command", { action, data });
const DataContext = createContext<{
  data: PublicData | null;
  error: string;
  refresh: () => Promise<void>;
}>({ data: null, error: "", refresh: async () => {} });
export function Provider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicData | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      setData(await api<PublicData>("public"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [refresh]);
  return (
    <DataContext.Provider value={{ data, error, refresh }}>
      {children}
    </DataContext.Provider>
  );
}
export const useSalon = () => useContext(DataContext);
