import { formatMoney } from "@huponx/ui-kit";

/** kWh with at most one decimal, in the language of the app: "12.5". */
export const formatKwh = (kwh: number, lang?: string): string => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(kwh);

/** VND (its minor unit is the VND itself): "1.234.500 ₫". */
export const formatVnd = (vnd: number, lang?: string): string => formatMoney(Math.round(vnd), "VND", lang);

/** A calendar day (YYYY-MM-DD) written in the language of the app, whatever the time zone of the device. */
export function formatDay(day: string, lang: string | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * The numbers of a date with two digits each, in the order the language writes them, joined by "/" (a label under a bar):
 * the separator of a language ("01-11" in Vietnamese) and its words ("tháng 11, 26") are left out.
 */
function numeric(day: string, lang: string | undefined, opts: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" })
    .formatToParts(new Date(Date.UTC(y, m - 1, d)))
    .filter((p) => p.type === "day" || p.type === "month" || p.type === "year")
    .map((p) => p.value)
    .join("/");
}

/** The day and the month, two digits each, in the order of the language: "19/11" in Vietnamese, "11/19" in English. */
export const shortDay = (day: string, lang: string | undefined): string => numeric(day, lang, { day: "2-digit", month: "2-digit" });

/** The month and the year of a month (YYYY-MM), two digits each, in the order of the language: "11/26". */
export const shortMonth = (month: string, lang: string | undefined): string => numeric(`${month}-01`, lang, { month: "2-digit", year: "2-digit" });

/** A month (YYYY-MM): "December 2026". */
export function formatMonth(month: string, lang: string | undefined, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }): string {
  return formatDay(`${month}-01`, lang, opts);
}
