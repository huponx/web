import { useEffect } from "react";
import type { RefObject } from "react";

/** The time an `ErrorAlert` takes to grow open (`Collapse`): the notice has no height before. */
const GROW_MS = 320;

/**
 * Brings an error into view when it shows up, so a message under the fold of a dialog or a long form is not missed.
 * Does nothing when it is already in view (`nearest`). Runs again once the notice has grown to its height. `dep`:
 * what the message says; a new message is revealed again.
 */
export function useReveal(ref: RefObject<HTMLElement>, active: boolean, dep?: unknown): void {
  useEffect(() => {
    if (!active) return;
    const show = () => ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    const frame = requestAnimationFrame(show);
    const later = setTimeout(show, GROW_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
    };
  }, [ref, active, dep]);
}
