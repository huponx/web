import { useCallback, useLayoutEffect, useRef } from "react";

/** Same as the `duration-200` of the dialogs. */
const EXIT_MS = 200;

/**
 * A dialog that its owner stops rendering (`{open ? <Dialog open /> : null}`) is removed at once, so Radix never plays
 * its exit animation. This keeps a copy of the overlay and the content on screen with `data-state="closed"` for the length of the
 * exit animation, then removes it. A dialog closed through `open={false}` plays its own animation and leaves nothing to copy.
 */
export function useExitGhost<T extends HTMLElement>() {
  const nodes = useRef(new Set<T>());
  // a callback ref; a node Radix removed itself (`open` turned false) is no longer connected and is skipped below
  const track = useCallback((node: T | null) => {
    if (node) nodes.current.add(node);
  }, []);
  useLayoutEffect(() => {
    const set = nodes.current;
    return () => {
      // the parent's cleanup runs before the children's DOM is removed, so the nodes are still attached
      const live = [...set].filter((n) => n.isConnected);
      if (live.length === 0 || typeof document.body.getAnimations !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const ghosts = live.map((n) => {
        const g = n.cloneNode(true) as HTMLElement;
        g.setAttribute("data-state", "closed");
        g.setAttribute("aria-hidden", "true");
        g.setAttribute("inert", "");
        g.removeAttribute("id");
        g.style.pointerEvents = "none";
        document.body.appendChild(g);
        return g;
      });
      window.setTimeout(() => ghosts.forEach((g) => g.remove()), EXIT_MS);
    };
  }, []);
  return track;
}
