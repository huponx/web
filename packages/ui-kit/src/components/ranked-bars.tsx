import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Progress } from "./ui/progress";

export interface RankedBar {
  id: string;
  /** The name; also what a screen reader hears for the bar. */
  label: string;
  icon?: ReactNode;
  /** The amount, already formatted. */
  amount: string;
  /** Muted text after the amount, like "(57%)". */
  note?: string;
  /** How full the bar is, 0 to 100. */
  share: number;
}

/** Bars with a name and an amount over each, biggest first (the caller orders them): the categories or the members of a period. */
export function RankedBars({ items, empty, className }: { items: RankedBar[]; empty?: ReactNode; className?: string }) {
  if (items.length === 0) return empty ? <>{empty}</> : null;
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {items.map((r) => (
        <li key={r.id} className="flex flex-col gap-1">
          <div className="flex justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              {r.icon}
              <span className="truncate">{r.label}</span>
            </span>
            <span className="tabular-nums">
              {r.amount}
              {r.note ? <span className="text-muted-foreground"> {r.note}</span> : null}
            </span>
          </div>
          <Progress value={Math.max(0, Math.min(100, r.share))} aria-label={r.label} className="h-2" />
        </li>
      ))}
    </ul>
  );
}
