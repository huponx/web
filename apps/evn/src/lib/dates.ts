/** Calendar days as `YYYY-MM-DD` strings and months as `YYYY-MM`, computed in UTC so that the time zone of the device never moves a day. */

export const DAY = /^\d{4}-\d{2}-\d{2}$/;

const parse = (day: string) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};

const format = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (day: string, n: number): string => format(new Date(parse(day).getTime() + n * 86_400_000));

/** Days from `a` to `b` (negative when b is before a). */
export const diffDays = (a: string, b: string): number => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

export const monthOf = (day: string): string => day.slice(0, 7);

export const dayOfMonth = (day: string): number => Number(day.slice(8, 10));

export const daysInMonth = (month: string): number => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export const monthStart = (month: string): string => `${month}-01`;

export const monthEnd = (month: string): string => `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Every day from `from` to `to`, both included (empty when `to` is before `from`). */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The `count` months ending at `month` (included), oldest first. */
export const lastMonths = (month: string, count: number): string[] => Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1));
