/**
 * Money in minor units. An amount is an integer of the smallest unit of its currency (VND has none, USD has cents):
 * the screens show and read it with `formatMoney` and `parseMoney`, the gateway carries it as a decimal string.
 */

const FALLBACK_EXPONENT: Record<string, number> = { VND: 0, JPY: 0, KRW: 0 };

/** Decimal places of a currency (ISO 4217). */
export function currencyExponent(currency: string): number {
  try {
    const d = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
    if (typeof d === "number") return d;
  } catch {
    // an unknown code: fall through
  }
  return FALLBACK_EXPONENT[currency] ?? 2;
}

/** `1234500` in VND becomes "1,234,500" (the grouping of the locale), without the currency symbol. */
export function formatAmount(minor: number, currency: string, locale?: string): string {
  const e = currencyExponent(currency);
  return new Intl.NumberFormat(locale, { minimumFractionDigits: e, maximumFractionDigits: e }).format(minor / 10 ** e);
}

/** With the currency: "1.234.500 ₫". */
export function formatMoney(minor: number, currency: string, locale?: string): string {
  const e = currencyExponent(currency);
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: e, maximumFractionDigits: e }).format(minor / 10 ** e);
  } catch {
    return `${formatAmount(minor, currency, locale)} ${currency}`;
  }
}

/** A short amount for an axis or a tight cell: "1.2M", "500K" (the currency is left out; the axis says it). */
export function formatCompactMoney(minor: number, currency: string, locale?: string): string {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(minor / 10 ** currencyExponent(currency));
}

/**
 * A short amount with its currency for a tight cell: "805,8N ₫" (vi), "₫805.8K" (en). The space between the figure and
 * the unit ("805,8 N") is dropped; an amount under a thousand is written whole, as `formatMoney` does.
 */
export function formatCompactMoneyWithCurrency(minor: number, currency: string, locale?: string): string {
  const major = minor / 10 ** currencyExponent(currency);
  if (Math.abs(major) < 1000) return formatMoney(minor, currency, locale);
  try {
    const parts = new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).formatToParts(major);
    return parts
      .filter((p, i) => !(p.type === "literal" && parts[i + 1]?.type === "compact" && parts[i - 1]?.type !== "currency"))
      .map((p) => p.value)
      .join("");
  } catch {
    return `${formatCompactMoney(minor, currency, locale)} ${currency}`;
  }
}

/** The amount as the gateway sends it (an int64 is a JSON string) read as a number; NaN for text that is not one. */
export function minorOf(v: string | number | undefined | null): number {
  if (v === undefined || v === null || v === "") return 0;
  return typeof v === "number" ? v : Number(v);
}

const SUFFIX: Record<string, number> = { k: 1e3, tr: 1e6, m: 1e6, mil: 1e6, b: 1e9, ty: 1e9 };

export type ParsedMoney = { ok: true; minor: number } | { ok: false };

/**
 * Reads what a person types into minor units: "45000", "45,000", "1.234.500" (grouping), "12.50" in USD, and with
 * `shorthand` "45k", "1.5tr", "2m" (k = thousand, tr / m = million, b / ty = billion). The decimal separator is the one of
 * the locale when there is no suffix; with a suffix both "." and "," are decimal marks ("1,5tr" = 1.5 million). Empty is
 * `ok: false`. The result is rounded to the minor unit; a negative or a zero amount is the caller's to refuse.
 */
export function parseMoney(text: string, currency: string, opts: { shorthand?: boolean; locale?: string } = {}): ParsedMoney {
  const e = currencyExponent(currency);
  let s = text.trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return { ok: false };
  let mult = 1;
  if (opts.shorthand) {
    const m = /^(.*?)(tr|mil|ty|k|m|b)$/.exec(s);
    if (m && m[1]) {
      mult = SUFFIX[m[2]!]!;
      s = m[1].replace(",", ".");
      if (!/^\d*\.?\d+$/.test(s) && !/^\d+\.?$/.test(s)) return { ok: false };
      const v = Number.parseFloat(s) * mult * 10 ** e;
      return Number.isFinite(v) ? { ok: true, minor: Math.round(v) } : { ok: false };
    }
  }
  if (!/^[\d.,]+$/.test(s)) return { ok: false };
  const decimal = decimalSeparator(opts.locale);
  const group = decimal === "," ? "." : ",";
  // a separator is the decimal mark only when it is the one of the locale and the currency has decimals; otherwise grouping
  const parts = s.split(decimal);
  let whole: string,
    frac = "";
  if (e > 0 && parts.length === 2 && !parts[1]!.includes(group)) {
    whole = parts[0]!.split(group).join("");
    frac = parts[1]!;
  } else if (parts.length === 1) {
    whole = s.split(group).join("");
  } else {
    // a decimal mark in a currency without decimals, or several marks: read them all as grouping
    whole = s.replace(/[.,]/g, "");
  }
  if (!/^\d+$/.test(whole || "0") || (frac && !/^\d+$/.test(frac))) return { ok: false };
  const v = Number.parseFloat(`${whole || "0"}.${frac || "0"}`) * 10 ** e;
  return Number.isFinite(v) ? { ok: true, minor: Math.round(v) } : { ok: false };
}

function decimalSeparator(locale?: string): "." | "," {
  try {
    const part = new Intl.NumberFormat(locale).formatToParts(1.1).find((p) => p.type === "decimal");
    return part?.value === "," ? "," : ".";
  } catch {
    return ".";
  }
}
