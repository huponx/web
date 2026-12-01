import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

/**
 * A figure that always fits its box: when it is wider than the room it has, it is scaled down (not below `min`) so it
 * is never cut or pushed out of its panel (1.000.000.000.000 in a card of a phone). It takes the width of its parent and
 * is measured again when the parent or the figure changes. The scale is a transform, so the layout around it (the
 * columns of a grid) does not depend on it and cannot loop.
 */
export function FitText({ children, className, align = "left", min = 0.4 }: { children: ReactNode; className?: string; align?: "left" | "right"; min?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const fit = useCallback(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i) return;
    i.style.transform = "";
    const need = i.offsetWidth;
    const have = b.clientWidth;
    if (need > have && have > 0) i.style.transform = `scale(${Math.max(min, have / need)})`;
  }, [min]);
  // the figure itself may change on any render
  useLayoutEffect(fit);
  useEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // the figure can change without this component rendering (a masked value revealed by a tap); a transform does not change this size, so it cannot loop
    ro.observe(i);
    // the width of the digits changes once the web font is in
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [fit]);
  return (
    <span ref={box} className={cn("block min-w-0 max-w-full overflow-hidden", align === "right" && "text-right", className)}>
      <span ref={inner} className={cn("inline-block whitespace-nowrap", align === "right" ? "origin-right" : "origin-left")}>
        {children}
      </span>
    </span>
  );
}
