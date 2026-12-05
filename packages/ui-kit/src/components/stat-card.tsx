import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { FitText } from "./fit-text";
import { Card, CardContent } from "./ui/card";

/** A figure with its name over it. Compact on a phone (small padding and text), roomier from `sm` up. */
export function StatCard({ label, children, compact, className }: { label: ReactNode; children: ReactNode; /** The figure written short, shown when the whole one does not fit. */ compact?: ReactNode; className?: string }) {
  return (
    <Card className={cn("gap-0.5 py-3 sm:gap-1.5 sm:py-5", className)}>
      <CardContent className="px-4 sm:px-5">
        <div className="text-xs text-muted-foreground sm:text-sm">{label}</div>
        <div className="text-base font-semibold sm:text-xl">
          <FitText compact={compact}>{children}</FitText>
        </div>
      </CardContent>
    </Card>
  );
}

const COLUMNS = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" } as const;

/** The grid of `StatCard`: two to a row on a phone, `columns` from `sm` up. */
export function StatGrid({ columns = 4, className, children }: { columns?: 2 | 3 | 4; className?: string; children: ReactNode }) {
  return <div className={cn("grid grid-cols-2 gap-3 sm:gap-4", COLUMNS[columns], className)}>{children}</div>;
}

export interface StatGroupItem {
  id: string;
  label: ReactNode;
  value: ReactNode;
  /** The figure written short, shown when the whole one does not fit. */
  compact?: ReactNode;
  /** A small line under the figure (a comparison with the last month). */
  note?: ReactNode;
}

/**
 * Figures that belong together: on a phone one card, a row for each (the name and the note on the left, the figure on the
 * right), so three of them do not take three cards of height; from `sm` up the same figures are separate cards in a grid.
 */
export function StatGroup({ items, columns = 3, className }: { items: StatGroupItem[]; columns?: 2 | 3 | 4; className?: string }) {
  return (
    <div
      className={cn("ui-glass grid divide-y rounded-xl border bg-card px-4 shadow-(--shadow-card)", "sm:gap-4 sm:divide-y-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 sm:shadow-none sm:backdrop-blur-none!", COLUMNS[columns], className)}
    >
      {items.map((i) => (
        <div
          key={i.id}
          className="ui-glass grid grid-cols-[1fr_auto] items-center gap-x-3 py-2.5 text-card-foreground max-sm:backdrop-blur-none! sm:grid-cols-1 sm:content-start sm:items-start sm:gap-y-1.5 sm:rounded-xl sm:border sm:bg-card sm:px-5 sm:py-5 sm:shadow-(--shadow-card)"
        >
          <div className="col-start-1 row-start-1 text-sm text-muted-foreground">{i.label}</div>
          <div className="col-start-2 row-span-2 row-start-1 min-w-0 justify-self-end text-base font-semibold max-sm:max-w-[65vw] sm:col-start-1 sm:row-span-1 sm:row-start-2 sm:justify-self-stretch sm:text-xl">
            <FitText align="right" compact={i.compact} className="sm:text-left">
              {i.value}
            </FitText>
          </div>
          {i.note ? <div className="col-start-1 row-start-2 text-xs text-muted-foreground sm:row-start-3">{i.note}</div> : null}
        </div>
      ))}
    </div>
  );
}
