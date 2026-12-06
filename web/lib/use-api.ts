"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api";
import { readCache, saveCache } from "./api/client";

export const RETRY_EVENT = "fruvanta:retry";

/**
 * Load data for a screen. Keeps the last good copy so the app can show saved info offline,
 * and reloads when the user taps "Retry" on the no-internet toast.
 */
export function useApi<T>(key: string | null, loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(key));
  const [stale, setStale] = useState(false);
  const router = useRouter();
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const load = useCallback(async () => {
    if (!key) return;
    setLoading(true);
    try {
      const d = await loaderRef.current();
      setData(d);
      setError(null);
      setStale(false);
      saveCache(key, d);
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, "Something went wrong.");
      if (err.status === 401) {
        router.replace("/login");
        return;
      }
      const cached = readCache<T>(key);
      if (cached && err.code === "offline") {
        setData(cached);
        setStale(true);
      }
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [key, router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on mount is the point
    load();
    const onRetry = () => load();
    window.addEventListener(RETRY_EVENT, onRetry);
    return () => window.removeEventListener(RETRY_EVENT, onRetry);
  }, [load]);

  return { data, setData, error, loading, stale, reload: load };
}
