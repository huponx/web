/** The residential tariff of EVN: the price of a kWh rises with the consumption of the month, then VAT is added. */

export interface Tier {
  /** The cumulative kWh of the month up to which the price applies; the last tier has none (it takes the rest). */
  upTo?: number;
  /** VND per kWh (VND minor units are VND). */
  price: number;
}

export interface Tariff {
  tiers: Tier[];
  /** 0.08 is 8 percent. */
  vat: number;
}

export interface TierPart {
  /** The kWh where the tier starts and where it ends (undefined: no end). */
  from: number;
  to?: number;
  kwh: number;
  price: number;
  cost: number;
}

export interface Cost {
  /** Before VAT, rounded to a whole VND. */
  energy: number;
  vat: number;
  total: number;
  parts: TierPart[];
}

/** How much of the consumption falls in each tier. */
export function tierParts(kwh: number, tiers: Tier[]): TierPart[] {
  const used = Math.max(0, Number.isFinite(kwh) ? kwh : 0);
  const parts: TierPart[] = [];
  let from = 0;
  for (const t of tiers) {
    const to = t.upTo;
    const inTier = Math.max(0, Math.min(used, to ?? Infinity) - from);
    parts.push({ from, to, kwh: inTier, price: t.price, cost: inTier * t.price });
    if (to === undefined) break;
    from = to;
  }
  return parts;
}

/** The bill for `kwh` in a month: energy by tiers (rounded to a whole VND), the VAT on it (rounded), and the total. */
export function monthCost(kwh: number, tariff: Tariff): Cost {
  const parts = tierParts(kwh, tariff.tiers);
  const energy = Math.round(parts.reduce((sum, p) => sum + p.cost, 0));
  const vat = Math.round(energy * tariff.vat);
  return { energy, vat, total: energy + vat, parts };
}
