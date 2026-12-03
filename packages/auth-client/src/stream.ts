import type { AuthClient } from "./client";

export interface StreamHandlers<T> {
  /** The stream is open (also after a reconnect). */
  onOpen?: () => void;
  /** A message, parsed; heartbeats and what is not JSON never get here. */
  onEvent: (event: T) => void;
  /** The stream broke; the browser reconnects by itself and `onOpen` runs again. */
  onError?: () => void;
}

/** How long a tab that went to the background keeps its streams before it closes them. */
export const HIDDEN_GRACE_MS = 5000;

/**
 * Opens a Server-Sent Events stream of the gateway with the session cookie (the gateway's `sse: true` routes:
 * the bell, the events of a workspace). Messages are JSON; the `heartbeat` ones that keep proxies from closing the
 * stream are skipped. Returns the function that closes it. Without `EventSource` (a test, an old browser) nothing
 * opens and the returned function does nothing.
 *
 * A tab in the background does not keep the stream open: a few seconds after it is hidden the stream is closed and it
 * opens again (`onOpen` runs again) when the tab is shown. Over HTTP/1.1 a browser holds at most 6 connections to one host
 * for ALL its tabs, and every open app takes one or two for its streams; a held stream would make the calls of the tab in
 * front (the sign-in check, a list) wait for a free connection. What happened meanwhile is read again by the callers when
 * the stream is ready again (see `useRealtime` and the bell).
 */
export function openStream<T extends object = Record<string, unknown>>(client: AuthClient, path: string, handlers: StreamHandlers<T>): () => void {
  if (typeof EventSource === "undefined") return () => undefined;
  let es: EventSource | undefined;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    if (es || stopped) return;
    const source = new EventSource(`${client.apiBase}${path}`, { withCredentials: true });
    es = source;
    source.onopen = () => handlers.onOpen?.();
    source.onerror = () => handlers.onError?.();
    source.onmessage = (e: MessageEvent<string>) => {
      let ev: T & { heartbeat?: boolean };
      try {
        ev = JSON.parse(e.data) as T & { heartbeat?: boolean };
      } catch {
        return;
      }
      if (ev === null || typeof ev !== "object" || ev.heartbeat) return;
      handlers.onEvent(ev);
    };
  };
  const disconnect = () => {
    es?.close();
    es = undefined;
  };
  const onVisibility = () => {
    clearTimeout(timer);
    if (document.visibilityState === "hidden") timer = setTimeout(disconnect, HIDDEN_GRACE_MS);
    else connect();
  };

  document.addEventListener("visibilitychange", onVisibility);
  if (document.visibilityState !== "hidden") connect(); // a tab that starts hidden opens when it is shown
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
    disconnect();
  };
}
