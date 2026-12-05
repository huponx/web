import type { Transaction } from "../finance";

export interface DayTotal {
  currency: string;
  in: number;
  out: number;
}

/** What came in and went out on a day, per currency: transfers and voided lines are not counted, a refund is money in. */
export function dayTotals(items: Transaction[]): DayTotal[] {
  const byCurrency = new Map<string, DayTotal>();
  for (const tx of items) {
    if (tx.voided || tx.type === "transfer") continue;
    const total = byCurrency.get(tx.currency) ?? { currency: tx.currency, in: 0, out: 0 };
    if (tx.type === "expense") total.out += tx.amount;
    else total.in += tx.amount;
    byCurrency.set(tx.currency, total);
  }
  return [...byCurrency.values()].filter((t) => t.in !== 0 || t.out !== 0);
}
