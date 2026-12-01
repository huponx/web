import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cn } from "../lib/cn";

export const MASK = "********";

interface Reveal {
  shown: boolean;
  toggle: () => void;
  hide: () => void;
}

/** Whether the figures are shown, for `delayMs` after a tap (a new tap starts over, a tap while shown hides). */
function useReveal(delayMs: number): Reveal {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setShown(false);
  }, []);
  const toggle = useCallback(() => {
    clearTimeout(timer.current);
    if (shown) {
      setShown(false);
      return;
    }
    setShown(true);
    timer.current = setTimeout(() => setShown(false), delayMs);
  }, [shown, delayMs]);
  return { shown, toggle, hide };
}

const GroupContext = createContext<Reveal | undefined>(undefined);

/** The masked values below it show and hide together: a tap on any of them (the total of a page, one row) reveals all, with one timer. */
export function MaskedGroup({ children, delayMs = 5000 }: { children: ReactNode; delayMs?: number }) {
  const r = useReveal(delayMs);
  const value = useMemo(() => r, [r.shown, r.toggle, r.hide]); // eslint-disable-line react-hooks/exhaustive-deps
  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>;
}

/**
 * A figure hidden from whoever looks over the shoulder: while `masked` it reads `********` and shows `children` only
 * after a tap, for `delayMs`, or until the next tap. The tap does not reach what holds the figure (a row that is a link
 * does not navigate). When `masked` is false the figure is rendered as it is.
 */
export function MaskedValue({
  masked,
  children,
  showLabel,
  hideLabel,
  delayMs = 5000,
  className,
}: {
  masked: boolean;
  children: ReactNode;
  showLabel: string;
  hideLabel: string;
  delayMs?: number;
  className?: string;
}) {
  const group = useContext(GroupContext);
  const own = useReveal(delayMs);
  const { shown, toggle } = group ?? own;
  // turning the mask off and on again must not leave a revealed figure behind
  useEffect(() => {
    if (!masked) own.hide();
  }, [masked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!masked) return <>{children}</>;

  function onClick(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggle();
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    toggle();
  }
  return (
    <span role="button" tabIndex={0} aria-pressed={shown} aria-label={shown ? hideLabel : showLabel} onClick={onClick} onKeyDown={onKeyDown} className={cn("cursor-pointer tabular-nums", className)}>
      {shown ? children : MASK}
    </span>
  );
}
