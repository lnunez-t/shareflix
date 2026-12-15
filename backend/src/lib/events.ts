/**
 * Bus d'événements en mémoire pour le temps réel (Server-Sent Events).
 * Une seule instance d'API : suffisant ici. Avec plusieurs instances, il faudrait
 * relayer ces événements (ex. LISTEN/NOTIFY PostgreSQL ou Redis pub/sub).
 */
export type UserEvent = { type: "notification" };
type Listener = (event: UserEvent) => void;

const listeners = new Map<string, Set<Listener>>();

/** Nombre maximal de flux ouverts en même temps par compte (onglets, appareils). */
export const MAX_STREAMS_PER_USER = 10;

export function streamCount(userId: string) {
  return listeners.get(userId)?.size ?? 0;
}

export function subscribe(userId: string, listener: Listener): () => void {
  let set = listeners.get(userId);
  if (!set) listeners.set(userId, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size) listeners.delete(userId);
  };
}

export function publish(userIds: Iterable<string>, event: UserEvent) {
  for (const id of userIds) {
    for (const listener of listeners.get(id) ?? []) listener(event);
  }
}
