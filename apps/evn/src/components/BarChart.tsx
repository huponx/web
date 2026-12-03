import { cn } from "@huponx/ui-kit";
import { useState } from "react";

/** What a row of the readout under the chart is about; the color is the one of the same thing in the drawing. */
export type DetailTone = "bar" | "line" | "catchUp" | "none" | "plain";

export interface Detail {
  text: string;
  value?: string;
  tone?: DetailTone;
}

export interface Bar {
  key: string;
  /** What a screen reader says for the bar (and what is shown under the chart when there is no `heading`): "3 Dec: 12.5 kWh". */
  title: string;
  /** Short text under the bar on the horizontal axis: "01/11". */
  label?: string;
  /** The readout of the bar that is picked: a heading and rows (text, value) each with the color of what it is. */
  heading?: string;
  details?: Detail[];
  /** undefined: nothing was read. */
  value?: number;
  /** A day that carries the consumption of the days before it. */
  tone?: "normal" | "catchUp";
  /** A second value on the same scale as the bars (the average of EVN), drawn as a point of a line over them. */
  line?: number;
}

/** The names of what the colors of a chart mean; an entry shows only when the chart has what it names. */
export interface Legend {
  bars: string;
  /** The line over the bars (the average of EVN). */
  line?: string;
  /** The days that carry the consumption of the days before them. */
  catchUp?: string;
  /** The bars with no reading. */
  none?: string;
}

// one color per meaning, the same in the drawing, in the legend and in the readout (the line is not the color of the catch-up days)
const BAR = { fill: "fill-primary", swatch: "bg-primary" };
const CATCH_UP = { fill: "fill-amber-500 dark:fill-amber-400", swatch: "bg-amber-500 dark:bg-amber-400" };
const NONE = { fill: "fill-muted-foreground/40", swatch: "bg-muted-foreground/40" };
const LINE = { stroke: "stroke-emerald-600 dark:stroke-emerald-400", fill: "fill-emerald-600 dark:fill-emerald-400", swatch: "bg-emerald-600 dark:bg-emerald-400" };

const SWATCH: Record<DetailTone, string> = {
  bar: `size-2.5 rounded-sm ${BAR.swatch}`,
  line: `h-0.5 w-3.5 ${LINE.swatch}`,
  catchUp: `size-2.5 rounded-sm ${CATCH_UP.swatch}`,
  none: `h-0.5 w-3 ${NONE.swatch}`,
  plain: "hidden",
};

const W = 10;
const H = 100;
const TICKS = 4;
/**
 * More bars than this and the labels under them are turned to read from the top (a month of days does not fit side by side
 * on a phone). On a phone every second label is also left out, counting from the last bar, so that the ones that remain do
 * not run into each other.
 */
const HORIZONTAL_LABELS_UP_TO = 14;

/** The top of the scale and the step: a round number (1, 2, 2.5, 5 times a power of ten) so the ticks read well. */
export function niceScale(max: number): { top: number; step: number } {
  const raw = Math.max(max, 1) / TICKS;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  const step = nf * p;
  return { top: step * TICKS, step };
}

/**
 * Bars drawn as SVG (the CSP allows no inline style, and the kit's charts are for money): one bar per entry on a scale with
 * a vertical axis (values) and a horizontal one (a label under each bar). A bar is a button: a tap, a hover or the keyboard
 * picks it and the readout under the chart says what it is, with the colors of the legend. No reading is a short grey tick.
 */
export function BarChart({
  bars,
  ariaLabel,
  first,
  last,
  unit,
  selected,
  onSelect,
  legend,
  locale,
  lineAxis,
}: {
  bars: Bar[];
  ariaLabel: string;
  first: string;
  last: string;
  unit: string;
  selected?: string;
  onSelect?: (key: string) => void;
  legend?: Legend;
  locale?: string;
  /**
   * The line has its own scale, with its axis on the right: for a line that is not in the unit of the bars (the average per
   * day over the total of a month). Without it the line shares the scale of the bars.
   */
  lineAxis?: boolean;
}) {
  const [picked, setPicked] = useState<string>();
  const n = bars.length;
  if (n === 0) return null;
  const active = selected ?? picked ?? bars[n - 1]!.key;
  const barMax = Math.max(...bars.map((b) => b.value ?? 0));
  const lineMax = Math.max(...bars.map((b) => b.line ?? 0));
  const { top, step } = niceScale(lineAxis ? barMax : Math.max(barMax, lineMax));
  const own = lineAxis ? niceScale(lineMax) : { top, step };
  const y = (v: number, t = top) => H - Math.max(0, (v / t) * (H - 2));
  const ticks = Array.from({ length: TICKS + 1 }, (_, i) => i * step);
  const lineTicks = Array.from({ length: TICKS + 1 }, (_, i) => i * own.step);
  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const lined = bars.flatMap((b, i) => (b.line === undefined ? [] : [{ x: i * W + W / 2, y: y(b.line, own.top) }]));
  const labelled = bars.some((b) => b.label);
  const vertical = n > HORIZONTAL_LABELS_UP_TO;
  const pick = (key: string) => {
    setPicked(key);
    onSelect?.(key);
  };
  const current = bars.find((b) => b.key === active);
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="text-xs text-muted-foreground">{unit}</div>
      <div className="flex gap-2">
        <div aria-hidden="true" className="flex h-40 w-9 shrink-0 flex-col justify-between text-right text-[10px] leading-none text-muted-foreground tabular-nums" data-testid="bar-y-axis">
          {[...ticks].reverse().map((v) => (
            <span key={v}>{num.format(v)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <svg viewBox={`0 0 ${n * W} ${H}`} preserveAspectRatio="none" role="group" aria-label={ariaLabel} className="block h-40 w-full max-w-full overflow-visible">
            {ticks.slice(1).map((v) => (
              <line key={v} x1={0} x2={n * W} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1={0} x2={n * W} y1={H} y2={H} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            {bars.map((b, i) => {
              const h = b.value === undefined ? 2 : Math.max(b.value > 0 ? 1 : 0, (b.value / top) * (H - 2));
              const color = b.value === undefined ? NONE.fill : b.tone === "catchUp" ? CATCH_UP.fill : BAR.fill;
              return (
                <g key={b.key}>
                  {b.key === active ? <rect x={i * W} y={0} width={W} height={H} className="fill-muted/70" /> : null}
                  <rect x={i * W + W * 0.15} y={H - h} width={W * 0.7} height={h} rx={0.8} className={color} />
                  <rect
                    x={i * W}
                    y={0}
                    width={W}
                    height={H}
                    role="button"
                    tabIndex={0}
                    aria-label={b.title}
                    aria-pressed={b.key === active}
                    className="cursor-pointer fill-transparent outline-none focus-visible:stroke-ring"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    onClick={() => pick(b.key)}
                    onPointerEnter={() => setPicked(b.key)}
                    onFocus={() => setPicked(b.key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        pick(b.key);
                      }
                    }}
                  />
                </g>
              );
            })}
            {lined.length > 1 ? (
              <polyline points={lined.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" className={LINE.stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" pointerEvents="none" data-testid="bar-line" />
            ) : null}
            {lined.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={0.9} className={LINE.fill} pointerEvents="none" />
            ))}
          </svg>
          {labelled ? (
            <div aria-hidden="true" className="mt-1 flex" data-testid="bar-x-axis">
              {bars.map((b, i) => (
                <span
                  key={b.key}
                  className={cn(
                    "flex min-w-0 flex-1 justify-center text-[10px] leading-none text-muted-foreground tabular-nums",
                    // on a phone every second label is left out (the slot stays, so the others keep under their bars)
                    (n - 1 - i) % 2 === 1 && "max-sm:invisible",
                    b.key === active && "font-semibold text-foreground",
                  )}
                  data-thinned={(n - 1 - i) % 2 === 1 ? "" : undefined}
                >
                  <span className={vertical ? "[writing-mode:vertical-rl] rotate-180" : undefined}>{b.label}</span>
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-1 flex justify-between text-xs text-muted-foreground" aria-hidden="true">
              <span>{first}</span>
              <span>{last}</span>
            </div>
          )}
        </div>
        {lineAxis && lined.length > 0 ? (
          <div aria-hidden="true" className="flex h-40 w-9 shrink-0 flex-col justify-between text-left text-[10px] leading-none text-emerald-700 tabular-nums dark:text-emerald-400" data-testid="bar-y2-axis">
            {[...lineTicks].reverse().map((v) => (
              <span key={v}>{num.format(v)}</span>
            ))}
          </div>
        ) : null}
      </div>
      {legend ? (
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" data-testid="bar-legend">
          <LegendItem swatch={SWATCH.bar} text={legend.bars} />
          {legend.line && lined.length > 0 ? <LegendItem swatch={SWATCH.line} text={legend.line} /> : null}
          {legend.catchUp && bars.some((b) => b.tone === "catchUp" && b.value !== undefined) ? <LegendItem swatch={SWATCH.catchUp} text={legend.catchUp} /> : null}
          {legend.none && bars.some((b) => b.value === undefined) ? <LegendItem swatch={SWATCH.none} text={legend.none} /> : null}
        </ul>
      ) : null}
      <figcaption aria-live="polite" className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-3" data-testid="bar-picked">
        <span className="text-sm font-semibold">{current?.heading ?? current?.title}</span>
        {current?.details && current.details.length > 0 ? (
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {current.details.map((d, i) => (
              <div key={i} className="flex items-center gap-2">
                <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span className={cn("inline-block shrink-0", SWATCH[d.tone ?? "plain"])} aria-hidden="true" />
                  {d.text}
                </dt>
                {d.value ? <dd className="font-semibold tabular-nums">{d.value}</dd> : null}
              </div>
            ))}
          </dl>
        ) : null}
      </figcaption>
    </figure>
  );
}

function LegendItem({ swatch, text }: { swatch: string; text: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className={cn("inline-block shrink-0", swatch)} aria-hidden="true" />
      {text}
    </li>
  );
}
