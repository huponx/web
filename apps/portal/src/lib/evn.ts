import type { IntegrationRecord } from "@huponx/integration-client";

/** The time zone of the readings: EVN's days are Vietnamese days. */
export const EVN_TIME_ZONE = "Asia/Ho_Chi_Minh";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const parse = (day: string) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};

/** `day` (YYYY-MM-DD) moved by `n` days, computed in UTC so the time zone of the device never moves a day. */
export const addDays = (day: string, n: number): string => new Date(parse(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** `month` (YYYY-MM) moved by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

const numeric = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);

interface Reading {
  meterId: string;
  date: string;
  kwh: number;
}

/** A `usage` record of granularity day; undefined for anything else (another kind or granularity, a broken payload). */
export function parseReading(r: IntegrationRecord): Reading | undefined {
  if (r.kind !== "usage") return undefined;
  let p: unknown;
  try {
    p = JSON.parse(r.payloadJson);
  } catch {
    return undefined;
  }
  if (typeof p !== "object" || p === null || Array.isArray(p)) return undefined;
  const { periodStart, quantity, granularity, meterId } = p as Record<string, unknown>;
  const kwh = numeric(quantity);
  if ((granularity ?? "day") !== "day" || typeof periodStart !== "string" || !DAY.test(periodStart) || kwh === undefined || kwh < 0) return undefined;
  return { meterId: typeof meterId === "string" ? meterId : "", date: periodStart, kwh };
}

/** What the home shows of the electricity: kWh of today and yesterday (undefined: no reading), of the month so far and of the last month up to the same day. */
export interface EvnSummary {
  today?: number;
  yesterday?: number;
  /** undefined while the month has no reading yet. */
  month?: number;
  lastMonthSame?: number;
  /** The day of the last reading of the month. */
  lastReading?: string;
}

/** The days of `records`, all meters added (a later record of the same meter and day replaces the earlier one), read at `today`. */
export function summarize(records: IntegrationRecord[], today: string): EvnSummary {
  const byKey = new Map<string, Reading>();
  for (const r of records) {
    const u = parseReading(r);
    if (u) byKey.set(`${u.meterId}\u0000${u.date}`, u);
  }
  const byDay = new Map<string, number>();
  for (const u of byKey.values()) byDay.set(u.date, (byDay.get(u.date) ?? 0) + u.kwh);
  const month = today.slice(0, 7);
  const sum = (from: string, to: string) => [...byDay].filter(([d]) => d >= from && d <= to).reduce((s, [, v]) => s + v, 0);
  const inMonth = [...byDay.keys()].filter((d) => d.startsWith(month) && d <= today).sort();
  const lastReading = inMonth[inMonth.length - 1];
  const last = shiftMonth(month, -1);
  return {
    today: byDay.get(today),
    yesterday: byDay.get(addDays(today, -1)),
    month: lastReading ? sum(`${month}-01`, lastReading) : undefined,
    // the month so far ends with the last reading (EVN is a day late): last month is taken up to the same day
    lastMonthSame: lastReading ? sum(`${last}-01`, `${last}-${lastReading.slice(8, 10)}`) : undefined,
    lastReading,
  };
}
