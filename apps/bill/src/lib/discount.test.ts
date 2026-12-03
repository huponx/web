import { discountOfDraft as discountOfDraftForTest } from "../components/DiscountField";
import { discountOf, parsePercent, percentOf, percentText, previewAdjust, previewPayment } from "./discount";

describe("percentOf", () => {
  it("rounds half up", () => {
    expect(percentOf(1_000_000, 1000)).toBe(100_000);
    expect(percentOf(1_005, 250)).toBe(25); // 25.125
    expect(percentOf(10, 5000)).toBe(5);
    expect(percentOf(1, 5000)).toBe(1); // 0.5 goes up
    expect(percentOf(1, 4999)).toBe(0);
  });
});

describe("parsePercent", () => {
  it("reads a percent as basis points", () => {
    expect(parsePercent("10")).toBe(1000);
    expect(parsePercent("2,5")).toBe(250);
    expect(parsePercent("2.5")).toBe(250);
    expect(parsePercent("0.01")).toBe(1);
    expect(parsePercent("99.99")).toBe(9999);
    expect(percentText(250)).toBe("2.5");
  });

  it("refuses 0, 100 and text", () => {
    for (const x of ["", "0", "0.00", "100", "abc", "1.234", "-5"]) expect(parsePercent(x)).toBeNull();
  });
});

describe("previewPayment", () => {
  it("settles 1,000,000 with 800,000 in cash and a fixed discount of 200,000", () => {
    expect(previewPayment(1_000_000, 800_000, { kind: "fixed", value: 200_000 })).toEqual({ cash: 800_000, discount: 200_000, remainingAfter: 0, problem: undefined });
  });

  it("takes a percent of what is left before the payment", () => {
    expect(discountOf(600_000, { kind: "percent", value: 1000 })).toBe(60_000);
    expect(previewPayment(600_000, 540_000, { kind: "percent", value: 1000 }).remainingAfter).toBe(0);
  });

  it("refuses more than what is left, discount included, and an empty amount", () => {
    expect(previewPayment(1_000_000, 900_000, { kind: "fixed", value: 200_000 }).problem).toBe("over_remaining");
    expect(previewPayment(1_000_000, 0, undefined).problem).toBe("amount_positive");
  });
});

describe("previewAdjust", () => {
  it("lowers 1,000,000 to 900,000 by a fixed or a percent discount, and shows 300,000 left after 600,000 paid", () => {
    expect(previewAdjust(1_000_000, 600_000, 0, { kind: "discount_fixed", amount: 100_000 })).toMatchObject({ newAmount: 900_000, delta: -100_000, remainingAfter: 300_000 });
    expect(previewAdjust(1_000_000, 600_000, 0, { kind: "discount_percent", percentBp: 1000 })).toMatchObject({ newAmount: 900_000, remainingAfter: 300_000 });
  });

  it("refuses to go below what is paid or held", () => {
    expect(previewAdjust(1_000_000, 600_000, 0, { kind: "discount_fixed", amount: 500_000 }).problem).toBe("adjust_below_paid");
    expect(previewAdjust(1_000_000, 600_000, 100_000, { kind: "set_amount", type: "actual_billed", newAmount: 650_000 }).problem).toBe("adjust_below_paid");
  });

  it("needs a surcharge to raise the amount, and a waiver goes to zero only when nothing is paid", () => {
    expect(previewAdjust(1_000_000, 0, 0, { kind: "set_amount", type: "surcharge", newAmount: 900_000 }).problem).toBe("must_increase");
    expect(previewAdjust(1_000_000, 0, 0, { kind: "set_amount", type: "waiver", newAmount: 0 })).toMatchObject({ newAmount: 0, problem: undefined });
    expect(previewAdjust(1_000_000, 1, 0, { kind: "set_amount", type: "waiver", newAmount: 0 }).problem).toBe("adjust_below_paid");
  });
});

describe("a draft", () => {
  it("is a discount only when it is valid", () => {
    expect(discountOfDraftForTest({ kind: "percent", fixed: null, percent: "2.5" })).toEqual({ kind: "percent", value: 250 });
    expect(discountOfDraftForTest({ kind: "fixed", fixed: 0, percent: "" })).toBeUndefined();
    expect(discountOfDraftForTest({ kind: "none", fixed: 5, percent: "" })).toBeUndefined();
  });
});
