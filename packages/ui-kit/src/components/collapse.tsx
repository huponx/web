import type { CSSProperties, ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** How long it takes to fade and give the space back (keep in step with `duration-300` below). */
const COLLAPSE_MS = 300;

/**
 * Shows its children with a fade and a growing height, and hides them the same way, so what is below slides instead of
 * jumping. A falsy child is "closed": the last content stays on screen while it leaves. Use it around a notice that
 * appears and goes (`<Collapse>{error ? <Alert>...</Alert> : null}</Collapse>`).
 */
export function Collapse({ children }: { children?: ReactNode }) {
  const open = Boolean(children);
  const wrap = useRef<HTMLDivElement>(null);
  const last = useRef<ReactNode>(children);
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  // the space the parent puts around the notice (`gap`) is not part of its height: it is pulled in as well
  const [pull, setPull] = useState<CSSProperties>({});
  if (open) last.current = children;

  const measure = () => {
    const el = wrap.current;
    if (!el?.parentElement) return {};
    const gap = parseFloat(getComputedStyle(el.parentElement).rowGap) || 0;
    // the gap that goes with the notice is the one after it, or before it when it is the last child
    return el.nextElementSibling ? { marginBottom: -gap } : { marginTop: -gap };
  };

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    setPull(measure());
    setShown(false);
    const id = setTimeout(() => setMounted(false), COLLAPSE_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // it appears collapsed (and with its gap pulled in), then grows on the next frame
  useLayoutEffect(() => {
    if (!open || !mounted || shown) return;
    setPull(measure());
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    // a grid row going from 0fr to 1fr animates the height of content whose height is not known
    <div
      ref={wrap}
      style={shown ? undefined : pull}
      className={`grid shrink-0 transition-[grid-template-rows,opacity,margin] duration-300 ease-out motion-reduce:transition-none ${shown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
    >
      <div className={shown ? "min-h-0" : "min-h-0 overflow-hidden"}>{open ? children : last.current}</div>
    </div>
  );
}
