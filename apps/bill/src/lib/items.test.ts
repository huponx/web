import { allocate, draftAmount, draftsInvalid, draftTotal, quantityOf, splitPreview } from "./items";
import type { ItemDraft } from "./items";

const d = (over: Partial<ItemDraft> = {}): ItemDraft => ({ key: "k", name: "Parking", unit: 60_000, quantity: "2", categoryId: "", ...over });

describe("quantityOf", () => {
  it("reads 1..1000, and nothing as 1", () => {
    expect(quantityOf("")).toBe(1);
    expect(quantityOf("2")).toBe(2);
    expect(quantityOf("1000")).toBe(1000);
    expect(quantityOf("0")).toBeNull();
    expect(quantityOf("1001")).toBeNull();
    expect(quantityOf("1.5")).toBeNull();
    expect(quantityOf("-1")).toBeNull();
  });
});

describe("draft amounts", () => {
  it("multiplies the unit price by the quantity", () => {
    expect(draftAmount(d())).toBe(120_000);
    expect(draftAmount(d({ quantity: "" }))).toBe(60_000);
    expect(draftAmount(d({ unit: null }))).toBe(0);
    expect(draftTotal([d(), d({ name: "Water", unit: 300_000, quantity: "1" })])).toBe(420_000);
  });

  it("flags a row that is not valid, and too many rows", () => {
    expect(draftsInvalid([d()])).toBe(false);
    expect(draftsInvalid([d({ name: " " })])).toBe(true);
    expect(draftsInvalid([d({ unit: 0 })])).toBe(true);
    expect(draftsInvalid([d({ quantity: "0" })])).toBe(true);
    expect(draftsInvalid(Array.from({ length: 21 }, () => d()))).toBe(true);
  });
});

describe("allocate", () => {
  it("adds up to the total, largest remainder first", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(10, [3, 0, 7])).toEqual([3, 0, 7]);
    expect(allocate(1, [1, 1])).toEqual([1, 0]);
    expect(allocate(0, [1, 2])).toEqual([0, 0]);
    expect(allocate(5, [0, 0])).toEqual([0, 0]);
  });
});

describe("splitPreview", () => {
  it("merges items of one category and leaves out a share of zero", () => {
    const items = [
      { amount: 300_000, financeCategoryId: "water" },
      { amount: 120_000, financeCategoryId: "park" },
      { amount: 580_000, financeCategoryId: "water" },
    ];
    const s = splitPreview(500_000, items);
    expect(s.map((x) => x.categoryId)).toEqual(["water", "park"]);
    expect(s.reduce((n, x) => n + x.amount, 0)).toBe(500_000);
    expect(splitPreview(1, items)).toHaveLength(1);
  });
});
