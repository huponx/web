import { describe, expect, it } from "vitest";
import type { Transaction } from "../finance";
import { dayTotals } from "./dayTotals";

const tx = (type: Transaction["type"], amount: number, extra: Partial<Transaction> = {}) => ({ type, amount, currency: "VND", voided: false, ...extra }) as Transaction;

describe("dayTotals", () => {
  it("sums expenses and income, leaving out transfers and voided lines", () => {
    const items = [tx("expense", 100), tx("expense", 250), tx("income", 1000), tx("refund", 50), tx("transfer", 999), tx("expense", 777, { voided: true })];
    expect(dayTotals(items)).toEqual([{ currency: "VND", in: 1050, out: 350 }]);
  });
  it("has nothing for a day of transfers", () => {
    expect(dayTotals([tx("transfer", 5)])).toEqual([]);
  });
  it("keeps currencies apart", () => {
    expect(dayTotals([tx("expense", 100), tx("expense", 5, { currency: "USD" })])).toEqual([
      { currency: "VND", in: 0, out: 100 },
      { currency: "USD", in: 0, out: 5 },
    ]);
  });
});
