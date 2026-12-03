import { useCallback, useEffect, useRef, useState } from "react";
import { useIdentity } from "../api";
import { move as moveUrl } from "./order";

const APP = "portal";
const CACHE = { order: "portal.home.order", hidden: "portal.home.hidden" } as const;

const isUrls = (v: unknown): v is string[] => Array.isArray(v) && v.every((u) => typeof u === "string");

function cached(key: string): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return isUrls(v) ? v : [];
  } catch {
    return [];
  }
}

function cache(key: string, urls: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(urls));
  } catch {
    // storage is off: the account keeps the layout anyway
  }
}

/**
 * The layout of the cards of the home, kept in the account (identity settings of the app "portal") so every device shows
 * the same: `order` (the urls, first to last) and `hidden` (the urls of the cards that are not shown). The copy in
 * localStorage makes the first paint after a reload already laid out; the account's value replaces it once read. A failed
 * read keeps what is there, a failed save is silent (the local layout stays, the next change saves again).
 */
export function useHomeLayout() {
  const api = useIdentity();
  const [order, setOrder] = useState<string[]>(() => cached(CACHE.order));
  const [hidden, setHidden] = useState<string[]>(() => cached(CACHE.hidden));
  const [ready, setReady] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    api
      .getMySettings(APP)
      .then((s) => {
        if (!live) return;
        if (isUrls(s.order)) {
          setOrder(s.order);
          cache(CACHE.order, s.order);
        }
        if (isUrls(s.hidden)) {
          setHidden(s.hidden);
          cache(CACHE.hidden, s.hidden);
        }
      })
      .catch(() => undefined)
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [api]);

  // one save after the other; the object is read again so other keys (and other devices' changes) are kept
  const save = useCallback(
    (patch: { order?: string[]; hidden?: string[] }) => {
      queue.current = queue.current.then(async () => api.putMySettings(APP, { ...(await api.getMySettings(APP)), ...patch })).catch(() => undefined);
    },
    [api],
  );

  /** Moves `url` within `current` (the urls as shown) and saves the result; returns it. */
  const move = useCallback(
    (current: string[], url: string, delta: number): string[] => {
      const next = moveUrl(current, url, delta);
      setOrder(next);
      cache(CACHE.order, next);
      save({ order: next });
      return next;
    },
    [save],
  );

  /** Shows or hides the card of `url` and saves it; returns whether it is hidden now. */
  const toggleHidden = useCallback(
    (url: string): boolean => {
      const next = hidden.includes(url) ? hidden.filter((u) => u !== url) : [...hidden, url];
      setHidden(next);
      cache(CACHE.hidden, next);
      save({ hidden: next });
      return next.includes(url);
    },
    [hidden, save],
  );

  return { order, hidden, move, toggleHidden, ready };
}
