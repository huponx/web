import type { Recurrence, Unit } from "../billApi";

export type Preset = "daily" | "weekly" | "monthly" | "quarterly" | "yearly" | "custom";
export const PRESETS: Preset[] = ["daily", "weekly", "monthly", "quarterly", "yearly", "custom"];
export const UNITS: Unit[] = ["day", "week", "month", "year"];

/** The largest `every` of each unit (the server refuses more). */
export const MAX_EVERY: Record<Unit, number> = { day: 366, week: 520, month: 120, year: 10 };

export type Rule = Omit<Recurrence, "anchorOn">;

/** The preset a rule is, or "custom". */
export function presetOf(r: Pick<Rule, "unit" | "every">): Preset {
  if (r.unit === "day" && r.every === 1) return "daily";
  if (r.unit === "week" && r.every === 1) return "weekly";
  if (r.unit === "month" && r.every === 1) return "monthly";
  if (r.unit === "month" && r.every === 3) return "quarterly";
  if (r.unit === "year" && r.every === 1) return "yearly";
  return "custom";
}

/** The unit and the step of a preset; custom keeps what the form has. */
export function unitOf(p: Preset, custom: { unit: Unit; every: number }): { unit: Unit; every: number } {
  switch (p) {
    case "daily":
      return { unit: "day", every: 1 };
    case "weekly":
      return { unit: "week", every: 1 };
    case "monthly":
      return { unit: "month", every: 1 };
    case "quarterly":
      return { unit: "month", every: 3 };
    case "yearly":
      return { unit: "year", every: 1 };
    default:
      return custom;
  }
}

/** The weekday (0 = Sunday), day of the month and month (1-12) of a YYYY-MM-DD date. */
export function partsOf(date: string): { dayOfWeek: number; dayOfMonth: number; month: number } {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return { dayOfWeek: new Date(y, m - 1, d).getDay(), dayOfMonth: d, month: m };
}

/** The fields of the rule the unit uses; the others are zero so that nothing stale is sent. */
export function ruleOf(unit: Unit, every: number, f: { dayOfWeek: number; dayOfMonth: number; month: number }): Rule {
  return { unit, every, dayOfWeek: unit === "week" ? f.dayOfWeek : 0, dayOfMonth: unit === "month" || unit === "year" ? f.dayOfMonth : 0, month: unit === "year" ? f.month : 0 };
}

/** The name of a weekday (0 = Sunday) in a language. */
export const weekdayName = (dow: number, lang: string): string => new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2023, 0, 1 + dow));
/** The name of a month (1-12) in a language. */
export const monthName = (m: number, lang: string): string => new Intl.DateTimeFormat(lang, { month: "long" }).format(new Date(2023, m - 1, 1));

// loose on purpose: the overloads of i18next's own `t` are not assignable to a narrower signature
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type T = (...args: any[]) => unknown;

/** A rule in words: "Monthly on day 15", "Every 2 weeks on Friday", "Yearly on 29 February". */
export function recurrenceText(translate: T, lang: string, r: Rule): string {
  const t = (key: string, options?: Record<string, unknown>): string => String(translate(key, options));
  const preset = presetOf(r);
  const day = r.dayOfMonth === 31 ? t("recurrence.lastDay") : String(r.dayOfMonth);
  const on = (): string => {
    switch (r.unit) {
      case "week":
        return t("recurrence.onWeekday", { day: weekdayName(r.dayOfWeek, lang) });
      case "month":
        return r.dayOfMonth === 31 ? t("recurrence.onLastDay") : t("recurrence.onDay", { day });
      case "year":
        return t("recurrence.onDate", { date: new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).format(new Date(2024, r.month - 1, r.dayOfMonth)) });
      default:
        return "";
    }
  };
  const head = preset === "custom" ? t("recurrence.everyN", { every: r.every, unit: t(`recurrence.units.${r.unit}`) }) : t(`recurrence.preset.${preset}`);
  return [head, on()].filter(Boolean).join(" ");
}
