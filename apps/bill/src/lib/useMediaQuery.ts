import { useEffect, useState } from "react";

/** Whether a media query matches now, and again when it changes (a window resized, a phone turned). Without `matchMedia` (a test) it is `fallback`. */
export function useMediaQuery(query: string, fallback = true): boolean {
  const read = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : fallback);
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const on = () => setMatches(list.matches);
    on();
    list.addEventListener("change", on);
    return () => list.removeEventListener("change", on);
  }, [query]);
  return matches;
}
