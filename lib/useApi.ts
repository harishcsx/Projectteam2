"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const reload = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}

/** Broadcast that progress may have changed (milestones, xp, streak). */
export const emitProgress = () => typeof window !== "undefined" && window.dispatchEvent(new Event("ss:progress"));
