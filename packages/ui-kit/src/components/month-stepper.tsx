import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { KeyboardEvent } from "react";
import { cn } from "../lib/cn";
import { PickerSurface, usePickerMode } from "./datetime/picker-surface";
import { Button } from "./ui/button";

/** `YYYY-MM` moved by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** The current month as `YYYY-MM`. */
export function thisMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export interface MonthStepperProps {
  /** `YYYY-MM`. */
  value: string;
  onChange: (month: string) => void;
  /** The earliest and the latest month that can be chosen (`YYYY-MM`). */
  min?: string;
  max?: string;
  locale?: string;
  /** `thisMonth`: the text of the shortcut back to the current month, shown in the picker while another month is chosen. */
  labels: { previous: string; next: string; thisMonth?: string };
  className?: string;
}

/** A month with a previous and a next button; the arrow keys move it while the group has the focus. The month opens a picker of months and years. */
export function MonthStepper({ value, onChange, min, max, locale, labels, className }: MonthStepperProps) {
  const [y, m] = value.split("-").map(Number) as [number, number];
  const label = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
  const prev = shiftMonth(value, -1);
  const next = shiftMonth(value, 1);
  const canPrev = !min || prev >= min;
  const canNext = !max || next <= max;
  const mode = usePickerMode();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(y);
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft" && canPrev) {
      e.preventDefault();
      onChange(prev);
    } else if (e.key === "ArrowRight" && canNext) {
      e.preventDefault();
      onChange(next);
    }
  }
  const key = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}`;
  const allowed = (k: string) => (!min || k >= min) && (!max || k <= max);
  const current = thisMonth();
  const monthName = (mm: number) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(2000, mm - 1, 1));
  return (
    <div role="group" aria-label={label} onKeyDown={onKey} className={cn("flex w-full items-center justify-between gap-1 sm:inline-flex sm:w-auto", className)}>
      <Button type="button" variant="outline" size="icon" aria-label={labels.previous} title={labels.previous} disabled={!canPrev} onClick={() => onChange(prev)}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <PickerSurface
        mode={mode}
        open={open}
        onOpenChange={(o) => {
          if (o) setYear(y);
          setOpen(o);
        }}
        title={label}
        align="center"
        className="sm:w-64"
        trigger={
          <button
            type="button"
            aria-live="polite"
            className="h-9 min-w-36 flex-1 rounded-md px-3 text-center text-sm font-medium capitalize tabular-nums outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-accent"
          >
            {label}
          </button>
        }
      >
        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" size="icon" aria-label={String(year - 1)} disabled={!!min && key(year - 1, 12) < min} onClick={() => setYear(year - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="text-sm font-medium tabular-nums">{year}</span>
          <Button type="button" variant="ghost" size="icon" aria-label={String(year + 1)} disabled={!!max && key(year + 1, 1) > max} onClick={() => setYear(year + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => {
            const k = key(year, mm);
            return (
              <Button
                key={mm}
                type="button"
                variant={k === value ? "default" : "ghost"}
                size="sm"
                className="capitalize"
                disabled={!allowed(k)}
                onClick={() => {
                  onChange(k);
                  setOpen(false);
                }}
              >
                {monthName(mm)}
              </Button>
            );
          })}
        </div>
        {labels.thisMonth && value !== current && allowed(current) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-center"
            onClick={() => {
              onChange(current);
              setOpen(false);
            }}
          >
            {labels.thisMonth}
          </Button>
        ) : null}
      </PickerSurface>
      <Button type="button" variant="outline" size="icon" aria-label={labels.next} title={labels.next} disabled={!canNext} onClick={() => onChange(next)}>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
