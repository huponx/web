import type { Tariff } from "./tariff";

export type ForecastMethod = "month" | "week";

/** What the evn app keeps in `consumerSettings.evn` of a connection. */
export interface EvnSettings {
  tariff: Tariff;
  forecast: ForecastMethod;
  /** Monthly consumption alerts; absent when there are none. */
  alerts?: { monthKwh: number[] };
}

/** At most this many monthly thresholds. */
export const MAX_ALERTS = 5;

export const CONSUMER = "evn";

export const DEFAULT_SETTINGS: EvnSettings = {
  tariff: {
    tiers: [{ upTo: 50, price: 1984 }, { upTo: 100, price: 2050 }, { upTo: 200, price: 2380 }, { upTo: 300, price: 2998 }, { upTo: 400, price: 3350 }, { price: 3460 }],
    vat: 0.08,
  },
  forecast: "month",
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** The object a connection keeps, keyed by consumer; {} for empty or broken text. */
export function parseConsumerSettings(json: string): Record<string, unknown> {
  if (!json) return {};
  try {
    const v: unknown = JSON.parse(json);
    return isObject(v) ? v : {};
  } catch {
    return {};
  }
}

function parseTariff(v: unknown): Tariff {
  if (!isObject(v) || !Array.isArray(v.tiers) || v.tiers.length === 0) return structuredClone(DEFAULT_SETTINGS.tariff);
  const tiers: Tariff["tiers"] = [];
  for (const raw of v.tiers) {
    const price = isObject(raw) ? num(raw.price) : undefined;
    if (price === undefined || price < 0) return structuredClone(DEFAULT_SETTINGS.tariff);
    const upTo = isObject(raw) ? num(raw.upTo) : undefined;
    tiers.push(upTo === undefined ? { price } : { upTo, price });
  }
  const vat = num(v.vat);
  return { tiers, vat: vat !== undefined && vat >= 0 && vat <= 1 ? vat : DEFAULT_SETTINGS.tariff.vat };
}

/** Thresholds as stored: positive numbers only, no duplicates, ascending, at most MAX_ALERTS. */
export function parseAlertThresholds(v: unknown): number[] {
  if (!isObject(v) || !Array.isArray(v.monthKwh)) return [];
  const ok = v.monthKwh.map(num).filter((n): n is number => n !== undefined && n > 0);
  return [...new Set(ok)].sort((a, b) => a - b).slice(0, MAX_ALERTS);
}

/** The settings of the evn consumer of a connection; the defaults for what is missing or not valid. */
export function parseEvnSettings(json: string): EvnSettings {
  const raw = parseConsumerSettings(json)[CONSUMER];
  if (!isObject(raw)) return structuredClone(DEFAULT_SETTINGS);
  const monthKwh = parseAlertThresholds(raw.alerts);
  return { tariff: parseTariff(raw.tariff), forecast: raw.forecast === "week" ? "week" : "month", ...(monthKwh.length > 0 ? { alerts: { monthKwh } } : {}) };
}

/**
 * The JSON to store: the settings of the other consumers stay as they are, and so do the keys of `evn` this app does not know;
 * tariff, forecast and alerts are replaced (no thresholds: `alerts.monthKwh` is removed).
 */
export function mergeConsumerSettings(existingJson: string, evn: EvnSettings): string {
  const all = parseConsumerSettings(existingJson);
  const old = isObject(all[CONSUMER]) ? all[CONSUMER] : {};
  const { alerts: oldAlerts, ...rest } = old;
  const { monthKwh: _drop, ...otherAlerts } = isObject(oldAlerts) ? oldAlerts : {};
  const monthKwh = evn.alerts?.monthKwh ?? [];
  const alerts = { ...otherAlerts, ...(monthKwh.length > 0 ? { monthKwh } : {}) };
  return JSON.stringify({ ...all, [CONSUMER]: { ...rest, tariff: evn.tariff, forecast: evn.forecast, ...(Object.keys(alerts).length > 0 ? { alerts } : {}) } });
}

/** The consumers of a connection with `evn` among them. */
export const withEvnConsumer = (consumers: string[]): string[] => (consumers.includes(CONSUMER) ? consumers : [...consumers, CONSUMER]);

/** What the form holds: text as typed, VAT in percent. */
export interface TariffDraft {
  /** One row per tier; the last row has no threshold. */
  tiers: { upTo: string; price: string }[];
  vatPercent: string;
}

/** At most this many tiers (a tariff of EVN has six; the form is not the place for more than a few). */
export const MAX_TIERS = 10;

/**
 * A tier more, before the last one (the one that takes the rest): its threshold is 50 kWh above the tier before and its
 * price is the one of the last tier, so the row is valid as it appears and the user changes the numbers.
 */
export function addTier(d: TariffDraft): TariffDraft {
  if (d.tiers.length >= MAX_TIERS) return d;
  const last = d.tiers[d.tiers.length - 1];
  const before = d.tiers.length >= 2 ? number(d.tiers[d.tiers.length - 2]!.upTo) : undefined;
  const row = { upTo: String(Math.round(((before ?? 0) + 50) * 10) / 10), price: last?.price ?? "" };
  return { ...d, tiers: [...d.tiers.slice(0, -1), row, ...(last ? [last] : [])] };
}

/** Takes a tier out; one tier always stays (a flat price). When the last one goes, the one before it takes the rest. */
export function removeTier(d: TariffDraft, i: number): TariffDraft {
  if (d.tiers.length <= 1 || i < 0 || i >= d.tiers.length) return d;
  return { ...d, tiers: d.tiers.filter((_, j) => j !== i) };
}

export const draftOf = (t: Tariff): TariffDraft => ({
  tiers: t.tiers.map((x) => ({ upTo: x.upTo === undefined ? "" : String(x.upTo), price: String(x.price) })),
  vatPercent: String(Math.round(t.vat * 10000) / 100),
});

export type TariffIssue = { code: "upToInvalid"; row: number } | { code: "upToNotIncreasing"; row: number } | { code: "priceInvalid"; row: number } | { code: "vatInvalid" };

const number = (text: string): number | undefined => {
  const t = text.trim().replace(",", ".");
  if (t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

/** The tariff of a form, or what is wrong with it: thresholds above zero and increasing, prices of at least 0, VAT from 0 to 100 percent. */
export function readDraft(d: TariffDraft): { tariff: Tariff; issues: [] } | { tariff?: undefined; issues: TariffIssue[] } {
  const issues: TariffIssue[] = [];
  const tiers: Tariff["tiers"] = [];
  let prev = 0;
  d.tiers.forEach((row, i) => {
    const price = number(row.price);
    if (price === undefined || price < 0) issues.push({ code: "priceInvalid", row: i });
    if (i === d.tiers.length - 1) {
      tiers.push({ price: price ?? 0 });
      return;
    }
    const upTo = number(row.upTo);
    if (upTo === undefined || upTo <= 0) issues.push({ code: "upToInvalid", row: i });
    else if (upTo <= prev) issues.push({ code: "upToNotIncreasing", row: i });
    else prev = upTo;
    tiers.push({ upTo: upTo ?? 0, price: price ?? 0 });
  });
  const vat = number(d.vatPercent);
  if (vat === undefined || vat < 0 || vat > 100) issues.push({ code: "vatInvalid" });
  if (issues.length > 0) return { issues };
  return { tariff: { tiers, vat: Math.round((vat as number) * 100) / 10000 }, issues: [] };
}

export type AlertIssue = { code: "alertInvalid"; row: number } | { code: "alertDecimals"; row: number } | { code: "alertDuplicate"; row: number } | { code: "alertTooMany" };

/** The thresholds of the alert fields (blank rows are ignored), ascending, or what is wrong: numbers above 0, one decimal at most, no duplicates, at most MAX_ALERTS. */
export function readAlerts(rows: string[]): { monthKwh: number[]; issues: [] } | { monthKwh?: undefined; issues: AlertIssue[] } {
  const issues: AlertIssue[] = [];
  const seen = new Set<number>();
  const values: number[] = [];
  rows.forEach((text, row) => {
    if (text.trim() === "") return;
    const n = number(text);
    if (n === undefined || n <= 0) issues.push({ code: "alertInvalid", row });
    else if (Math.abs(Math.round(n * 10) / 10 - n) > 1e-9) issues.push({ code: "alertDecimals", row });
    else if (seen.has(n)) issues.push({ code: "alertDuplicate", row });
    else {
      seen.add(n);
      values.push(n);
    }
  });
  if (values.length + issues.length > MAX_ALERTS) issues.push({ code: "alertTooMany" });
  if (issues.length > 0) return { issues };
  return { monthKwh: values.sort((a, b) => a - b), issues: [] };
}

/** The tier boundaries of a tariff (cumulative kWh), at most MAX_ALERTS of them. */
export const tierBoundaries = (t: Tariff): number[] => t.tiers.flatMap((x) => (x.upTo === undefined ? [] : [x.upTo])).slice(0, MAX_ALERTS);
