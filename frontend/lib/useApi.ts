"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api";

type State<T> = { path: string | null; data: T | undefined; error: ApiError | null };

/**
 * Charge `path` (GET) et recharge quand il change. `null` = ne rien charger.
 * `mutate` permet une mise à jour locale immédiate (UI optimiste).
 */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path: null, data: undefined, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    apiFetch<T>(path)
      .then((data) => !cancelled && setState({ path, data, error: null }))
      .catch((err) => {
        if (cancelled) return;
        const error = err instanceof ApiError ? err : new ApiError(0, "UNKNOWN", "Une erreur est survenue.");
        setState({ path, data: undefined, error });
      });
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const mutate = useCallback(
    (updater: (data: T) => T) => setState((s) => (s.data === undefined ? s : { ...s, data: updater(s.data) })),
    [],
  );

  const current = state.path === path;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: !!path && !current,
    reload,
    mutate,
  };
}

/** Valeur retardée (pour ne pas appeler l'API à chaque frappe). */
export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
