import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

const LINE = "inline-block max-w-full overflow-hidden text-ellipsis whitespace-nowrap align-bottom";

/**
 * A figure that stays inside its box. When it is wider than the room it has, `compact` (the same figure written short,
 * "805,8N ₫") takes its place and a tap on it opens the whole figure; without `compact`, or when the short one does not
 * fit either, the figure is cut with an ellipsis. It takes the width of its parent and is measured again when the parent
 * or the figure changes. While the short one is shown it is named by the whole figure, so a screen reader never reads it.
 */
export function FitText({ children, compact, className, align = "left" }: { children: ReactNode; compact?: ReactNode; className?: string; align?: "left" | "right" }) {
  const box = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLElement | null>(null);
  const probe = useRef<HTMLSpanElement | null>(null);
  const [short, setShort] = useState(false);
  const [whole, setWhole] = useState<string>();
  const has = compact !== undefined && compact !== null;
  const fit = useCallback(() => {
    const b = box.current;
    if (!b || !has) return setShort(false);
    // the whole figure is measured where it is shown, or by the hidden copy while the short one is shown, so showing the
    // short one does not change what is measured
    const need = short ? probe.current?.scrollWidth : line.current?.scrollWidth;
    setShort(need !== undefined && b.clientWidth > 0 && need > b.clientWidth);
    setWhole(probe.current?.textContent ?? undefined);
  }, [has, short]);
  // the figure itself may change on any render
  useLayoutEffect(fit);
  useEffect(() => {
    const b = box.current;
    if (!b || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // the figure can change without this component rendering (a masked value revealed by a tap)
    if (line.current) ro.observe(line.current);
    if (probe.current) ro.observe(probe.current);
    // the width of the digits changes once the web font is in
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [fit, short]);
  return (
    <span ref={box} className={cn("relative block min-w-0 max-w-full", align === "right" && "text-right", className)}>
      {short ? (
        <>
          <Popover>
            <PopoverTrigger asChild>
              <button
                ref={(el) => {
                  line.current = el;
                }}
                type="button"
                aria-label={whole}
                onClick={(e: MouseEvent) => e.stopPropagation()}
                className={cn(LINE, "cursor-pointer appearance-none border-0 bg-transparent p-0 text-inherit [font:inherit]")}
              >
                {compact}
              </button>
            </PopoverTrigger>
            <PopoverContent align="center" className="w-auto px-3 py-2 text-sm font-medium tabular-nums whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
              {children}
            </PopoverContent>
          </Popover>
          <span
            ref={(el) => {
              probe.current = el;
              el?.setAttribute("inert", "");
            }}
            aria-hidden="true"
            className="pointer-events-none invisible block h-0 overflow-hidden whitespace-nowrap"
          >
            {children}
          </span>
        </>
      ) : (
        <span
          ref={(el) => {
            line.current = el;
          }}
          className={LINE}
        >
          {children}
        </span>
      )}
    </span>
  );
}
