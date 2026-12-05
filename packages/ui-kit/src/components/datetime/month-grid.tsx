import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button } from "../ui/button";

const key = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/** The months of one year (3 by 4) under the year with its previous and next buttons: what the month pickers choose from. `value` is `YYYY-MM`; a month outside `min` and `max` is off. */
export function MonthGrid({
  value,
  year,
  onYear,
  min,
  max,
  locale,
  onPick,
  size = "sm",
}: {
  value: string;
  year: number;
  onYear: (year: number) => void;
  min?: string;
  max?: string;
  locale?: string;
  onPick: (month: string) => void;
  size?: "sm" | "lg";
}) {
  const allowed = (k: string) => (!min || k >= min) && (!max || k <= max);
  const name = (m: number) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(2000, m - 1, 1));
  return (
    <>
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="icon" aria-label={String(year - 1)} disabled={!!min && key(year - 1, 12) < min} onClick={() => onYear(year - 1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="text-sm font-medium tabular-nums">{year}</span>
        <Button type="button" variant="ghost" size="icon" aria-label={String(year + 1)} disabled={!!max && key(year + 1, 1) > max} onClick={() => onYear(year + 1)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
          const k = key(year, m);
          return (
            <Button key={m} type="button" variant={k === value ? "default" : "ghost"} size="sm" aria-pressed={k === value} className={cn("capitalize", size === "lg" && "h-11 text-base")} disabled={!allowed(k)} onClick={() => onPick(k)}>
              {name(m)}
            </Button>
          );
        })}
      </div>
    </>
  );
}
