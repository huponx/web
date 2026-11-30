import type { AuthClient } from "./client";

export interface StreamHandlers<T> {
  /** The stream is open (also after a reconnect). */
  onOpen?: () => void;
  /** A message, parsed; heartbeats and what is not JSON never get here. */
  onEvent: (event: T) => void;
  /** The stream broke; the browser reconnects by itself and `onOpen` runs again. */
  onError?: () => void;
}

/**
 * Opens a Server-Sent Events stream of the gateway with the session cookie (the gateway's `sse: true` routes:
 * the bell, the events of a workspace). Messages are JSON; the `heartbeat` ones that keep proxies from closing the
 * stream are skipped. Returns the function that closes it. Without `EventSource` (a test, an old browser) nothing
 * opens and the returned function does nothing.
 */
export function openStream<T extends object = Record<string, unknown>>(client: AuthClient, path: string, handlers: StreamHandlers<T>): () => void {
  if (typeof EventSource === "undefined") return () => undefined;
  const es = new EventSource(`${client.apiBase}${path}`, { withCredentials: true });
  es.onopen = () => handlers.onOpen?.();
  es.onerror = () => handlers.onError?.();
  es.onmessage = (e: MessageEvent<string>) => {
    let ev: T & { heartbeat?: boolean };
    try {
      ev = JSON.parse(e.data) as T & { heartbeat?: boolean };
    } catch {
      return;
    }
    if (ev === null || typeof ev !== "object" || ev.heartbeat) return;
    handlers.onEvent(ev);
  };
  return () => es.close();
}
