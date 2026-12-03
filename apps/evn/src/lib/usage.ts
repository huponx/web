import type { IntegrationRecord } from "@huponx/integration-client";
import { addDays, dayOfMonth, daysInMonth, DAY, diffDays, eachDay, monthEnd, monthOf, monthStart, shiftMonth } from "./dates";

/** One day of one meter, as the `usage` records of the integration service carry it. */
export interface DayUsage {
  meterId: string;
  /** YYYY-MM-DD */
  date: string;
  kwh: number;
  /** EVN's average per day up to that day, when it gives one. */
  average?: number;
  costMinor?: number;
}

/** A day of the chosen meter (or of all of them added). */
export interface Day {
  date: string;
  kwh: number;
  average?: number;
  costMinor?: number;
}

export interface Invoice {
  /** YYYY-MM */
  period: string;
  amountMinor: number;
  paid: boolean;
}

export const ALL_METERS = "all";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numeric = (v: unknown): number | undefined => (finite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

function payload(r: IntegrationRecord): Record<string, unknown> | undefined {
  try {
    const v: unknown = JSON.parse(r.payloadJson);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** A `usage` record of granularity day; undefined for anything else (another kind or granularity, a broken payload). */
export function parseUsage(r: IntegrationRecord): DayUsage | undefined {
  if (r.kind !== "usage") return undefined;
  const p = payload(r);
  if (!p) return undefined;
  const date = p.periodStart;
  const kwh = numeric(p.quantity);
  if ((p.granularity ?? "day") !== "day" || typeof date !== "string" || !DAY.test(date) || kwh === undefined || kwh < 0) return undefined;
  return { meterId: typeof p.meterId === "string" ? p.meterId : "", date, kwh, average: numeric(p.average), costMinor: numeric(p.costMinor) };
}

/** An `invoice` record; undefined for anything else. */
export function parseInvoice(r: IntegrationRecord): Invoice | undefined {
  if (r.kind !== "invoice") return undefined;
  const p = payload(r);
  const amount = p ? numeric(p.amountMinor) : undefined;
  if (!p || amount === undefined || typeof p.period !== "string" || !/^\d{4}-\d{2}$/.test(p.period)) return undefined;
  return { period: p.period, amountMinor: amount, paid: p.paid === true };
}

/** The usage of the records, one entry per meter and day (a later record of the same day replaces the earlier one). */
export function usageOf(records: IntegrationRecord[]): DayUsage[] {
  const byKey = new Map<string, DayUsage>();
  for (const r of records) {
    const u = parseUsage(r);
    if (u) byKey.set(`${u.meterId}\u0000${u.date}`, u);
  }
  return [...byKey.values()];
}

/** The meters that have usage, sorted. */
export const metersOf = (usage: DayUsage[]): string[] => [...new Set(usage.map((u) => u.meterId))].sort();

const add = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

/** One entry per day, oldest first: the meter chosen, or all of them added. */
export function daily(usage: DayUsage[], meter: string = ALL_METERS): Day[] {
  const byDate = new Map<string, Day>();
  for (const u of usage) {
    if (meter !== ALL_METERS && u.meterId !== meter) continue;
    const d = byDate.get(u.date);
    byDate.set(u.date, d ? { date: u.date, kwh: d.kwh + u.kwh, average: add(d.average, u.average), costMinor: add(d.costMinor, u.costMinor) } : { date: u.date, kwh: u.kwh, average: u.average, costMinor: u.costMinor });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The kWh from `from` to `to` (both included). */
export const sumRange = (days: Day[], from: string, to: string): number => days.filter((d) => d.date >= from && d.date <= to).reduce((s, d) => s + d.kwh, 0);

export const kwhOn = (days: Day[], date: string): number | undefined => days.find((d) => d.date === date)?.kwh;

export interface MonthTotal {
  month: string;
  kwh: number;
  /** Days with a reading. */
  readings: number;
}

export function monthTotals(days: Day[], months: string[]): MonthTotal[] {
  return months.map((month) => {
    const of = days.filter((d) => monthOf(d.date) === month);
    return { month, kwh: of.reduce((s, d) => s + d.kwh, 0), readings: of.length };
  });
}

/**
 * The average per day EVN reports for a month: the value of its last reading (EVN's figure is the average of the month up
 * to that day, so the last one is the average of the month so far). undefined when no day of the month has one.
 */
export function monthAverage(days: Day[], month: string): number | undefined {
  const of = days.filter((d) => monthOf(d.date) === month && d.average !== undefined);
  return of.length === 0 ? undefined : of[of.length - 1]!.average;
}

export interface Gaps {
  /** Days between the first and the last reading of the range that have none. */
  missing: string[];
  /** The days that follow a missing one: EVN adds what was not read to the next day, so they are high. */
  catchUp: string[];
}

/**
 * The days without a reading. Only days between the first and the last reading of the range count: before the first one
 * the meter may not have been linked yet, after the last one EVN has not published yet.
 */
export function gaps(days: Day[], from: string, to: string): Gaps {
  const inRange = days.filter((d) => d.date >= from && d.date <= to);
  if (inRange.length === 0) return { missing: [], catchUp: [] };
  const have = new Set(inRange.map((d) => d.date));
  const first = inRange[0]!.date;
  const last = inRange[inRange.length - 1]!.date;
  const missing = eachDay(first, last).filter((d) => !have.has(d));
  const catchUp = [...new Set(missing.map((d) => addDays(d, 1)))].filter((d) => have.has(d));
  return { missing, catchUp };
}

export type Method = "month" | "week";

export interface Projection {
  /** The latest day with a reading. */
  lastDate: string;
  /** kWh of the month from its first day to `lastDate`. */
  monthToDate: number;
  /** The days of the month that `monthToDate` covers (the day of the month of `lastDate`; 0 when the month has no reading yet). */
  elapsed: number;
  remaining: number;
  /** kWh a day, by the method used. */
  perDay: number;
  projected: number;
  /** The method that gave `perDay`: "week" instead of "month" while the month has no reading yet. */
  method: Method;
}

/**
 * The consumption at the end of `month`: what was used so far plus the average a day times the days left. The average is
 * either the one of the whole month so far, or the one of the last 7 days (it may reach back into the previous month; when
 * the readings begin later than that, the days there are). Days after the last reading count as left: EVN is a day late.
 * undefined without any reading up to today.
 */
export function project(days: Day[], today: string, method: Method, month: string = monthOf(today)): Projection | undefined {
  const known = days.filter((d) => d.date <= today && d.date <= monthEnd(month));
  if (known.length === 0) return undefined;
  const lastDate = known[known.length - 1]!.date;
  const first = known[0]!.date;
  const inMonth = lastDate >= monthStart(month);
  const elapsed = inMonth ? dayOfMonth(lastDate) : 0;
  const monthToDate = inMonth ? sumRange(days, monthStart(month), lastDate) : 0;
  const total = daysInMonth(month);
  const remaining = inMonth ? total - elapsed : total;
  let perDay: number;
  let used: Method = method;
  if (method === "month" && elapsed > 0) {
    perDay = monthToDate / elapsed;
  } else {
    used = "week";
    const from = addDays(lastDate, -6) < first ? first : addDays(lastDate, -6);
    perDay = sumRange(days, from, lastDate) / (diffDays(from, lastDate) + 1);
  }
  return { lastDate, monthToDate, elapsed, remaining, perDay, projected: monthToDate + perDay * remaining, method: used };
}

/** The first threshold the month has not reached yet (kWh `soFar` at or above a threshold has passed it), and what is left to it; undefined when all passed or none. */
export function nextAlert(thresholds: number[], soFar: number): { at: number; left: number } | undefined {
  const at = [...thresholds].sort((a, b) => a - b).find((x) => soFar < x);
  return at === undefined ? undefined : { at, left: Math.round((at - soFar) * 10) / 10 };
}

/** The thresholds the projected month would reach (those at or below `projected`) and the ones it would not. */
export function projectedAlerts(thresholds: number[], projected: number): { passed: number[]; clear: number[] } {
  const sorted = [...thresholds].sort((a, b) => a - b);
  return { passed: sorted.filter((x) => projected >= x), clear: sorted.filter((x) => projected < x) };
}

/** One month of one meter: the history EVN keeps of the consumption (`usage` records of granularity month). */
export interface MonthUsage {
  meterId: string;
  /** YYYY-MM */
  month: string;
  kwh: number;
  costMinor?: number;
}

/** A `usage` record of granularity month; undefined for anything else (another kind or granularity, a broken payload). */
export function parseMonthUsage(r: IntegrationRecord): MonthUsage | undefined {
  if (r.kind !== "usage") return undefined;
  const p = payload(r);
  if (!p || p.granularity !== "month" || typeof p.periodStart !== "string" || !/^\d{4}-\d{2}/.test(p.periodStart)) return undefined;
  const kwh = numeric(p.quantity);
  if (kwh === undefined || kwh < 0) return undefined;
  return { meterId: typeof p.meterId === "string" ? p.meterId : "", month: p.periodStart.slice(0, 7), kwh, costMinor: numeric(p.costMinor) };
}

/** The months of the records, one entry per meter and month (a later record replaces the earlier one). */
export function monthUsageOf(records: IntegrationRecord[]): MonthUsage[] {
  const byKey = new Map<string, MonthUsage>();
  for (const r of records) {
    const u = parseMonthUsage(r);
    if (u) byKey.set(`${u.meterId}\u0000${u.month}`, u);
  }
  return [...byKey.values()];
}

/** A month of the chosen meter (or of all of them added). */
export interface MonthKwh {
  month: string;
  kwh: number;
  costMinor?: number;
}

/** One entry per month, oldest first: the meter chosen, or all of them added. */
export function monthly(usage: MonthUsage[], meter: string = ALL_METERS): MonthKwh[] {
  const byMonth = new Map<string, MonthKwh>();
  for (const u of usage) {
    if (meter !== ALL_METERS && u.meterId !== meter) continue;
    const m = byMonth.get(u.month);
    byMonth.set(u.month, m ? { month: u.month, kwh: m.kwh + u.kwh, costMinor: add(m.costMinor, u.costMinor) } : { month: u.month, kwh: u.kwh, costMinor: u.costMinor });
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** A month and the same month a year before; undefined: EVN has no figure for it. */
export interface YearPair {
  /** YYYY-MM */
  month: string;
  /** The same month a year before. */
  previousMonth: string;
  current?: number;
  previous?: number;
}

/**
 * The last `count` months, each with the same month a year before. The last month is the latest one with a figure that is not
 * after `upTo` (the month of today: a bill is known a month late), so the chart reads from the first month of the
 * period to the latest one, over the end of a year. Empty without a figure in that range.
 */
export function yearComparison(months: MonthKwh[], upTo: string, count = 12): YearPair[] {
  const known = new Map(months.map((m) => [m.month, m.kwh]));
  const end = months
    .map((m) => m.month)
    .filter((m) => m <= upTo)
    .pop();
  if (!end) return [];
  const pairs: YearPair[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = shiftMonth(end, -i);
    const previousMonth = shiftMonth(month, -12);
    pairs.push({ month, previousMonth, current: known.get(month), previous: known.get(previousMonth) });
  }
  return pairs.some((p) => p.current !== undefined || p.previous !== undefined) ? pairs : [];
}
