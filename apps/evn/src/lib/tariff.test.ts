import { monthCost, tierParts } from "./tariff";
import { DEFAULT_SETTINGS } from "./settings";

const { tariff } = DEFAULT_SETTINGS;

describe("monthCost", () => {
  it("is zero without consumption", () => {
    expect(monthCost(0, tariff)).toMatchObject({ energy: 0, vat: 0, total: 0 });
    expect(monthCost(-5, tariff).total).toBe(0);
    expect(monthCost(Number.NaN, tariff).total).toBe(0);
  });

  it("prices the first tier only", () => {
    expect(monthCost(30, tariff).energy).toBe(30 * 1984);
  });

  it("adds the tiers up to the one the consumption reaches", () => {
    // 50 x 1984 + 50 x 2050 + 20 x 2380
    expect(monthCost(120, tariff).energy).toBe(99_200 + 102_500 + 47_600);
    // exactly at a threshold the next tier is not used
    expect(monthCost(100, tariff).energy).toBe(99_200 + 102_500);
  });

  it("uses the last tier above 400 kWh and adds VAT rounded to a whole VND", () => {
    const energy = 50 * 1984 + 50 * 2050 + 100 * 2380 + 100 * 2998 + 100 * 3350 + 50 * 3460;
    const c = monthCost(450, tariff);
    expect(c.energy).toBe(energy);
    expect(c.vat).toBe(Math.round(energy * 0.08));
    expect(c.total).toBe(c.energy + c.vat);
  });

  it("rounds a fractional consumption to a whole VND", () => {
    expect(monthCost(10.5, tariff).energy).toBe(Math.round(10.5 * 1984));
  });

  it("splits the consumption by tier", () => {
    const parts = tierParts(120, tariff.tiers);
    expect(parts.map((p) => p.kwh)).toEqual([50, 50, 20, 0, 0, 0]);
    expect(parts[2]).toMatchObject({ from: 100, to: 200, price: 2380 });
    expect(parts[5]).toMatchObject({ from: 400, to: undefined });
  });

  it("works with another tariff and VAT 0", () => {
    const c = monthCost(10, { tiers: [{ price: 1000 }], vat: 0 });
    expect(c).toMatchObject({ energy: 10_000, vat: 0, total: 10_000 });
  });
});
