import { cn } from "../lib/cn";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/*
 * Two small charts drawn as SVG. No chart library: the CSP allows no inline style, and a library would bring one. Colours are
 * classes (so Tailwind sees them and the dark theme works); the sizes are attributes. The chart is drawn at the pixel width of its box,
 * so its text never shrinks on a phone. A tap or a hover on a month shows its figures under the chart.
 */

const HEIGHT = 220;
const MARGIN = { top: 10, right: 10, bottom: 26, left: 44 };

/** The width of the box, kept up to date. */
function useWidth(fallback = 560) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.floor(entry.contentRect.width)));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A step of 1, 2, 2.5, 5 or 10 times a power of ten, at least `v`. */
function niceStep(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** The scale of the y axis: round values from below the lowest to above the highest (and always through zero). */
function scaleOf(min: number, max: number) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const step = niceStep((hi - lo || 1) / 4);
  const from = Math.floor(lo / step) * step;
  const to = Math.max(Math.ceil(hi / step) * step, from + step);
  const ticks: number[] = [];
  for (let v = from; v <= to + step / 2; v += step) ticks.push(v);
  return { from, to, ticks };
}

function Frame({ width, ticks, y, compact, children }: { width: number; ticks: number[]; y: (v: number) => number; compact: (v: number) => string; children: ReactNode }) {
  return (
    <>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(v)} y2={y(v)} className={v === 0 ? "stroke-muted-foreground/60" : "stroke-border"} strokeWidth={1} />
          <text x={MARGIN.left - 6} y={y(v)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[11px] tabular-nums">
            {compact(v)}
          </text>
        </g>
      ))}
      {children}
    </>
  );
}

/** The labels of the x axis: counted from the last month, as many as fit side by side (the width of the longest one decides). The first and the last stay inside the chart. */
function xLabels(labels: string[], x: (i: number) => number, slot: number, y: number, width: number) {
  const chars = Math.max(...labels.map((l) => l.length));
  const every = Math.max(1, Math.ceil((chars * 6.4 + 14) / Math.max(1, slot)));
  return labels.map((l, i) => {
    if ((labels.length - 1 - i) % every !== 0) return null;
    const half = l.length * 3.2;
    const at = x(i);
    const [anchor, px] = at + half > width - 2 ? (["end", width - 2] as const) : at - half < 2 ? (["start", 2] as const) : (["middle", at] as const);
    return (
      <text key={i} x={px} y={y} textAnchor={anchor} className="fill-muted-foreground text-[11px]">
        {l}
      </text>
    );
  });
}

export interface CashFlowPoint {
  label: string;
  income: number;
  expense: number;
  net: number;
}

/** Income and expense per month as pairs of bars, the net as a line over them. */
export function CashFlowChart({ data, compact, format, labels, ariaLabel }: { data: CashFlowPoint[]; compact: (v: number) => string; format: (v: number) => string; labels: { income: string; expense: string; net: string }; ariaLabel: string }) {
  const [box, width] = useWidth();
  const [picked, setPicked] = useState<number>();
  const n = data.length;
  const active = Math.min(picked ?? n - 1, n - 1);
  if (n === 0) return null;
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { from, to, ticks } = scaleOf(Math.min(...data.map((d) => d.net)), Math.max(...data.flatMap((d) => [d.income, d.expense])));
  const y = (v: number) => MARGIN.top + plotH - ((v - from) / (to - from)) * plotH;
  const slot = plotW / n;
  const cx = (i: number) => MARGIN.left + slot * (i + 0.5);
  const barW = Math.min(26, Math.max(4, slot * 0.34));
  const a = data[active]!;
  return (
    <div className="flex flex-col gap-3" ref={box}>
      <svg width={width} height={HEIGHT} role="img" aria-label={ariaLabel} className="block max-w-full">
        <Frame width={width} ticks={ticks} y={y} compact={compact}>
          <rect x={MARGIN.left + slot * active} y={MARGIN.top} width={slot} height={plotH} className="fill-muted/70" />
          {data.map((d, i) => (
            <g key={i}>
              <rect x={cx(i) - barW - 1} y={y(d.income)} width={barW} height={Math.max(0, y(0) - y(d.income))} rx={2} className="fill-emerald-500 dark:fill-emerald-400" />
              <rect x={cx(i) + 1} y={y(d.expense)} width={barW} height={Math.max(0, y(0) - y(d.expense))} rx={2} className="fill-rose-500 dark:fill-rose-400" />
            </g>
          ))}
          {n > 1 ? <polyline points={data.map((d, i) => `${cx(i)},${y(d.net)}`).join(" ")} className="fill-none stroke-foreground/70" strokeWidth={1.5} /> : null}
          {data.map((d, i) => (
            <circle key={i} cx={cx(i)} cy={y(d.net)} r={3} className="fill-background stroke-foreground" strokeWidth={1.5} />
          ))}
          {xLabels(
            data.map((d) => d.label),
            cx,
            slot,
            HEIGHT - 8,
            width,
          )}
          {data.map((_, i) => (
            <rect key={i} x={MARGIN.left + slot * i} y={MARGIN.top} width={slot} height={plotH} fill="transparent" onPointerEnter={() => setPicked(i)} onClick={() => setPicked(i)} />
          ))}
        </Frame>
      </svg>
      {/* the month picked: its name, then the three figures side by side (name over amount), so a phone shows them on one row */}
      <div className="flex flex-col gap-1.5" aria-live="polite">
        <span className="text-sm font-medium">{a.label}</span>
        <dl className="grid grid-cols-3 gap-3 [&>*:nth-child(1)]:justify-self-start [&>*:nth-child(2)]:justify-self-center [&>*:nth-child(3)]:justify-self-end">
          <Figure swatch="bg-emerald-500 dark:bg-emerald-400" label={labels.income} value={format(a.income)} />
          <Figure swatch="bg-rose-500 dark:bg-rose-400" label={labels.expense} value={format(a.expense)} />
          <Figure swatch="border-2 border-foreground bg-background" label={labels.net} value={format(a.net)} />
        </dl>
      </div>
    </div>
  );
}

function Figure({ swatch, label, value, shown, onToggle }: { swatch: string; label: string; value: string; shown?: boolean; onToggle?: () => void }) {
  const name = (
    <>
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", swatch, shown === false && "opacity-30")} />
      <span className="truncate" title={label}>
        {label}
      </span>
    </>
  );
  return (
    <div className={cn("flex min-w-0 max-w-full flex-col gap-0.5 text-left", shown === false && "opacity-50")}>
      <dt className="text-xs text-muted-foreground">
        {onToggle ? (
          <button type="button" aria-pressed={shown} onClick={onToggle} className="flex max-w-full items-center gap-1.5 rounded-sm text-left outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
            {name}
          </button>
        ) : (
          <span className="flex items-center gap-1.5">{name}</span>
        )}
      </dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

// whole class names, so that the style sheet has them
const PHONE_COLS = ["", "grid-cols-[repeat(1,auto)]", "grid-cols-[repeat(2,auto)]", "grid-cols-[repeat(3,auto)]"];
const WIDE_COLS = ["", "sm:grid-cols-[repeat(1,auto)]", "sm:grid-cols-[repeat(2,auto)]", "sm:grid-cols-[repeat(3,auto)]", "sm:grid-cols-[repeat(4,auto)]", "sm:grid-cols-[repeat(5,auto)]"];

export interface LineSeries {
  id: string;
  label: string;
  values: number[];
  /** Classes of the line, of its dots and of its swatch in the legend. */
  line: string;
  dot: string;
  swatch: string;
  /** A dash pattern (`6 3`) for a line whose colour another one has too. */
  dash?: string;
}

/**
 * One line per series over the months; the legend under it names them and, for the month picked, gives the figures.
 * The legend lists every series and each name toggles its line; `initialShown` is how many (the first ones) are drawn at first.
 */
export function LineChart({ labels, series, compact, format, ariaLabel, initialShown }: { labels: string[]; series: LineSeries[]; compact: (v: number) => string; format: (v: number) => string; ariaLabel: string; initialShown?: number }) {
  const [box, width] = useWidth();
  const [picked, setPicked] = useState<number>();
  // the series the person switched, against the default of `initialShown`
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
  const isShown = (id: string, i: number) => i < (initialShown ?? series.length) !== flipped.has(id);
  const toggle = (id: string) =>
    setFlipped((f) => {
      const next = new Set(f);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const drawn = series.filter((x, i) => isShown(x.id, i));
  const n = labels.length;
  const active = Math.min(picked ?? n - 1, n - 1);
  if (n === 0 || series.length === 0) return null;
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { from, to, ticks } = scaleOf(0, Math.max(0, ...drawn.flatMap((s) => s.values)));
  const y = (v: number) => MARGIN.top + plotH - ((v - from) / (to - from)) * plotH;
  const pad = 12;
  const x = (i: number) => (n === 1 ? MARGIN.left + plotW / 2 : MARGIN.left + pad + ((plotW - 2 * pad) / (n - 1)) * i);
  const slot = n === 1 ? plotW : (plotW - 2 * pad) / (n - 1);
  return (
    <div className="flex flex-col gap-3" ref={box}>
      <svg width={width} height={HEIGHT} role="img" aria-label={ariaLabel} className="block max-w-full">
        <Frame width={width} ticks={ticks} y={y} compact={compact}>
          <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={MARGIN.top + plotH} className="stroke-muted-foreground/50" strokeWidth={1} strokeDasharray="3 3" />
          {drawn.map((s) => (
            <g key={s.id}>
              {n > 1 ? <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} className={cn("fill-none", s.line)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash} /> : null}
              {s.values.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r={i === active ? 4 : 2.5} className={s.dot} />
              ))}
            </g>
          ))}
          {xLabels(labels, x, slot, HEIGHT - 8, width)}
          {labels.map((_, i) => (
            <rect key={i} x={x(i) - slot / 2} y={MARGIN.top} width={slot} height={plotH} fill="transparent" onPointerEnter={() => setPicked(i)} onClick={() => setPicked(i)} />
          ))}
        </Frame>
      </svg>
      {/* the month picked: its name, then one block per category (name over amount), two or three to a row */}
      <div className="flex flex-col gap-1.5" aria-live="polite">
        <span className="text-sm font-medium">{labels[active]}</span>
        {/* spread over the width: the first column at the left edge, the last at the right edge, the ones between evenly; each column is as wide as its widest block, so the rows line up. A phone has up to three columns, a wider screen up to five */}
        <dl className={cn("grid justify-between gap-x-3 gap-y-2 sm:gap-x-6", PHONE_COLS[Math.min(series.length, 3)], WIDE_COLS[Math.min(series.length, 5)])}>
          {series.map((s, i) => (
            <Figure key={s.id} swatch={s.swatch} label={s.label} value={format(s.values[active] ?? 0)} shown={isShown(s.id, i)} onToggle={() => toggle(s.id)} />
          ))}
        </dl>
      </div>
    </div>
  );
}
