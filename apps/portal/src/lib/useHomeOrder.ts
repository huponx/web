import { useCallback, useEffect, useRef, useState } from "react";
import { useIdentity } from "../api";
import { move as moveUrl } from "./order";

const APP = "portal";
const CACHE = "portal.home.order";

const isOrder = (v: unknown): v is string[] => Array.isArray(v) && v.every((u) => typeof u === "string");

function cached(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CACHE) ?? "[]");
    return isOrder(v) ? v : [];
  } catch {
    return [];
  }
}

function cache(order: string[]) {
  try {
    localStorage.setItem(CACHE, JSON.stringify(order));
  } catch {
    // storage is off: the account keeps the order anyway
  }
}

/**
 * The order of the cards of the home, kept in the account (identity settings of the app "portal") so every device shows
 * the same. The copy in localStorage makes the first paint after a reload already ordered; the account's value replaces it
 * once read. A failed read keeps what is there, a failed save is silent (the local order stays, the next change saves again).
 */
export function useHomeOrder() {
  const api = useIdentity();
  const [order, setOrder] = useState<string[]>(cached);
  const [ready, setReady] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    api
      .getMySettings(APP)
      .then((s) => {
        if (live && isOrder(s.order)) {
          setOrder(s.order);
          cache(s.order);
        }
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [api]);

  /** Moves `url` within `current` (the urls as shown) and saves the result; returns it. */
  const move = useCallback(
    (current: string[], url: string, delta: number): string[] => {
      const next = moveUrl(current, url, delta);
      setOrder(next);
      cache(next);
      // one save after the other; the object is read again so other keys (and other devices' changes) are kept
      queue.current = queue.current
        .then(async () => api.putMySettings(APP, { ...(await api.getMySettings(APP)), order: next }))
        .catch(() => undefined);
      return next;
    },
    [api],
  );

  return { order, move, ready };
}
