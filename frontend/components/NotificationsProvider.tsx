"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { API_URL, apiFetch, refreshSession } from "@/lib/api";

/** « poll » : interroge l'API toutes les 30 s (hébergement serverless, où un flux SSE ne tient pas). */
const MODE = process.env.NEXT_PUBLIC_REALTIME === "poll" ? "poll" : "sse";
const POLL_INTERVAL_MS = 30_000;

type NotificationsContextValue = {
  /** Nombre de non-lus reçu en direct (null tant que le flux n'a rien envoyé). */
  unread: number | null;
  /** Change à chaque nouvelle notification reçue : sert à recharger une liste affichée. */
  arrivals: number;
};

const NotificationsContext = createContext<NotificationsContextValue>({ unread: null, arrivals: 0 });

/**
 * Ouvre un flux Server-Sent Events tant que l'utilisateur est connecté. Le serveur ferme le flux
 * quand l'access token expire : on rafraîchit alors la session puis on se reconnecte.
 */
export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<NotificationsContextValue>({ unread: null, arrivals: 0 });

  // Mode « poll » : nombre de non-lus à intervalle régulier, seulement quand l'onglet est visible.
  useEffect(() => {
    if (!userId || MODE !== "poll") return;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const { unread } = await apiFetch<{ unread: number }>("/me/notifications/unread");
        if (!stopped) {
          setState((s) => ({ unread, arrivals: s.unread !== null && unread > s.unread ? s.arrivals + 1 : s.arrivals }));
        }
      } catch {
        // Réseau ou session : on réessaiera au prochain tour.
      }
    };
    void check();
    const timer = setInterval(check, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      setState({ unread: null, arrivals: 0 });
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || MODE !== "sse" || typeof EventSource === "undefined") return;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let failures = 0;

    const connect = () => {
      source = new EventSource(`${API_URL}/me/events`, { withCredentials: true });
      source.addEventListener("notification", (e) => {
        failures = 0;
        const { unread } = JSON.parse((e as MessageEvent<string>).data) as { unread: number };
        setState((s) => ({ unread, arrivals: s.unread !== null && unread > s.unread ? s.arrivals + 1 : s.arrivals }));
      });
      source.onerror = async () => {
        // CONNECTING = le navigateur réessaie seul ; CLOSED = refus (souvent 401 : token expiré).
        if (!source || source.readyState !== EventSource.CLOSED || stopped) return;
        source.close();
        failures++;
        if (failures > 5 || !(await refreshSession()) || stopped) return;
        timer = setTimeout(connect, Math.min(30_000, 1_000 * 2 ** failures));
      };
    };
    connect();

    return () => {
      stopped = true;
      clearTimeout(timer);
      source?.close();
      setState({ unread: null, arrivals: 0 });
    };
  }, [userId]);

  return <NotificationsContext.Provider value={state}>{children}</NotificationsContext.Provider>;
}

export function useLiveNotifications() {
  return useContext(NotificationsContext);
}
