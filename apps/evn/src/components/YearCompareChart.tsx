import { cn } from "@huponx/ui-kit";
import { useState } from "react";
import type { YearPair } from "../lib/usage";
import { niceScale } from "./BarChart";

// two bars per month: the same month a year before (grey) next to this period (the color of the app)
const CURRENT = { fill: "fill-primary", swatch: "bg-primary" };
const PREVIOUS = { fill: "fill-slate-400 dark:fill-slate-500", swatch: "bg-slate-400 dark:bg-slate-500" };

const W = 10;
const H = 100;
const TICKS = 4;

export interface YearCompareLabels {
  /** The unit above the axis: "kWh". */
  unit: string;
  ariaLabel: string;
  /** The legend and the readout: "This period" / "A year before". */
  current: string;
  previous: string;
  /** The readout: "Difference". */
  difference: string;
  noReading: string;
  /** What a screen reader says for a month: (month, value, previous value). */
  title: (month: string, current: string, previous: string) => string;
}

/**
 * The consumption of each of the last months next to the same month a year before, drawn as SVG (the CSP allows no inline
 * style): a pair of bars per month on a shared scale. A pair is a button: a tap, a hover or the keyboard picks it and the
 * readout under the chart gives both figures and the difference. A month without a figure is a short grey tick.
 */
export function YearCompareChart({
  pairs,
  locale,
  labels,
  monthName,
  monthLabel,
  formatKwh,
}: {
  pairs: YearPair[];
  locale?: string;
  labels: YearCompareLabels;
  /** "November 2026" */
  monthName: (month: string) => string;
  /** The short label under a pair: the number of the month ("11"), so that twelve of them fit side by side in any language. */
  monthLabel: (month: string) => string;
  /** The number of a figure: "161". */
  formatKwh: (kwh: number) => string;
}) {
  const [picked, setPicked] = useState<string>();
  const n = pairs.length;
  if (n === 0) return null;
  const active = picked ?? pairs[n - 1]!.month;
  const max = Math.max(...pairs.flatMap((p) => [p.current ?? 0, p.previous ?? 0]));
  const { top, step } = niceScale(max);
  const y = (v: number) => H - Math.max(0, (v / top) * (H - 2));
  const ticks = Array.from({ length: TICKS + 1 }, (_, i) => i * step);
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const height = (v?: number) => (v === undefined ? 2 : Math.max(v > 0 ? 1 : 0, (v / top) * (H - 2)));
  const show = (v?: number) => (v === undefined ? labels.noReading : `${formatKwh(v)} ${labels.unit}`);
  const current = pairs.find((p) => p.month === active);
  const diff = current && current.current !== undefined && current.previous !== undefined ? current.current - current.previous : undefined;
  const percent = diff !== undefined && current!.previous ? (diff / current!.previous!) * 100 : undefined;
  const signed = (v: number, digits: number) => `${v > 0 ? "+" : ""}${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v)}`;
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="text-xs text-muted-foreground">{labels.unit}</div>
      <div className="flex gap-2">
        <div aria-hidden="true" className="flex h-40 w-9 shrink-0 flex-col justify-between text-right text-[10px] leading-none text-muted-foreground tabular-nums" data-testid="compare-y-axis">
          {[...ticks].reverse().map((v) => (
            <span key={v}>{num.format(v)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <svg viewBox={`0 0 ${n * W} ${H}`} preserveAspectRatio="none" role="group" aria-label={labels.ariaLabel} className="block h-40 w-full max-w-full overflow-visible">
            {ticks.slice(1).map((v) => (
              <line key={v} x1={0} x2={n * W} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1={0} x2={n * W} y1={H} y2={H} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            {pairs.map((p, i) => (
              <g key={p.month}>
                {p.month === active ? <rect x={i * W} y={0} width={W} height={H} className="fill-muted/70" /> : null}
                <rect x={i * W + W * 0.1} y={H - height(p.previous)} width={W * 0.38} height={height(p.previous)} rx={0.6} className={p.previous === undefined ? "fill-muted-foreground/40" : PREVIOUS.fill} data-testid="compare-previous" />
                <rect x={i * W + W * 0.52} y={H - height(p.current)} width={W * 0.38} height={height(p.current)} rx={0.6} className={p.current === undefined ? "fill-muted-foreground/40" : CURRENT.fill} data-testid="compare-current" />
                <rect
                  x={i * W}
                  y={0}
                  width={W}
                  height={H}
                  role="button"
                  tabIndex={0}
                  aria-label={labels.title(monthName(p.month), show(p.current), show(p.previous))}
                  aria-pressed={p.month === active}
                  className="cursor-pointer fill-transparent outline-none focus-visible:stroke-ring"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  onClick={() => setPicked(p.month)}
                  onPointerEnter={() => setPicked(p.month)}
                  onFocus={() => setPicked(p.month)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setPicked(p.month);
                    }
                  }}
                />
              </g>
            ))}
          </svg>
          <div aria-hidden="true" className="mt-1 flex" data-testid="compare-x-axis">
            {pairs.map((p) => (
              <span key={p.month} className={cn("flex min-w-0 flex-1 justify-center text-[10px] leading-none text-muted-foreground", p.month === active && "font-semibold text-foreground")}>
                {monthLabel(p.month)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" data-testid="compare-legend">
        <li className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block size-2.5 shrink-0 rounded-sm", CURRENT.swatch)} aria-hidden="true" />
          {labels.current}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className={cn("inline-block size-2.5 shrink-0 rounded-sm", PREVIOUS.swatch)} aria-hidden="true" />
          {labels.previous}
        </li>
      </ul>
      <figcaption aria-live="polite" className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-3" data-testid="compare-picked">
        {current ? (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex items-center gap-2">
              <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("inline-block size-2.5 shrink-0 rounded-sm", CURRENT.swatch)} aria-hidden="true" />
                {monthName(current.month)}
              </dt>
              <dd className="font-semibold tabular-nums">{show(current.current)}</dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("inline-block size-2.5 shrink-0 rounded-sm", PREVIOUS.swatch)} aria-hidden="true" />
                {monthName(current.previousMonth)}
              </dt>
              <dd className="font-semibold tabular-nums">{show(current.previous)}</dd>
            </div>
            {diff !== undefined ? (
              <div className="flex items-center gap-2">
                <dt className="text-muted-foreground">{labels.difference}</dt>
                <dd className="font-semibold tabular-nums" data-testid="compare-diff">
                  {signed(diff, 1)} {labels.unit}
                  {percent !== undefined ? ` (${signed(percent, 1)}%)` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </figcaption>
    </figure>
  );
}
