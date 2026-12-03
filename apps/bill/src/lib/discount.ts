import type { AdjustChange, Discount } from "../billApi";

// Display-only previews. The server computes the real numbers (half-up on the obligation, never below what is paid); these
// functions follow the same rules so that the dialog can show cash, discount and what is left before anything is sent.

/** `amount × bp / 10000` rounded half-up (basis points: 1000 = 10%). */
export function percentOf(amount: number, bp: number): number {
  return Number((BigInt(Math.round(amount)) * BigInt(Math.round(bp)) + 5000n) / 10000n);
}

/** What a person typed as a percent ("10", "2.5", "2,5") in basis points; null when it is not 0.01 to 99.99. */
export function parsePercent(text: string): number | null {
  const s = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 1 && bp <= 9999 ? bp : null;
}

/** Basis points as the text of a percent ("250" is "2.5"). */
export function percentText(bp: number): string {
  return String(bp / 100);
}

/** A problem a preview found: the `errors.reason.<code>` that says it. */
export type PreviewProblem = "over_remaining" | "adjust_below_paid" | "discount_zero" | "must_decrease" | "must_increase" | "negative_amount" | "amount_positive";

export interface PaymentPreview {
  /** Money that really moves (Finance sees only this). */
  cash: number;
  discount: number;
  /** What is left of the bill after this payment and its discount. */
  remainingAfter: number;
  problem?: PreviewProblem;
}

/** A payment-level discount: a percent is of the remaining before the payment. */
export function discountOf(remaining: number, d: Discount | undefined): number {
  if (!d) return 0;
  return d.kind === "fixed" ? d.value : percentOf(remaining, d.value);
}

export function previewPayment(remaining: number, amount: number, d: Discount | undefined): PaymentPreview {
  const discount = discountOf(remaining, d);
  const remainingAfter = remaining - amount - discount;
  const problem: PreviewProblem | undefined = amount <= 0 ? "amount_positive" : d && discount <= 0 ? "discount_zero" : remainingAfter < 0 ? "over_remaining" : undefined;
  return { cash: amount, discount, remainingAfter, problem };
}

export interface AdjustPreview {
  newAmount: number;
  /** Signed: new minus old. */
  delta: number;
  remainingAfter: number;
  problem?: PreviewProblem;
}

export function previewAdjust(amount: number, paid: number, held: number, change: AdjustChange | undefined): AdjustPreview {
  const floor = paid + held;
  if (!change) return { newAmount: amount, delta: 0, remainingAfter: amount - floor };
  let next = amount;
  let problem: PreviewProblem | undefined;
  if (change.kind === "discount_fixed") {
    next = amount - change.amount;
    if (change.amount <= 0) problem = "discount_zero";
  } else if (change.kind === "discount_percent") {
    const cut = percentOf(amount, change.percentBp);
    next = amount - cut;
    if (cut <= 0) problem = "discount_zero";
  } else {
    next = change.type === "waiver" ? 0 : change.newAmount;
    if (next < 0) problem = "negative_amount";
    else if (change.type === "surcharge" && next <= amount) problem = "must_increase";
    else if (change.type === "waiver" && amount === 0) problem = "must_decrease";
  }
  if (!problem && next < floor) problem = "adjust_below_paid";
  return { newAmount: next, delta: next - amount, remainingAfter: next - floor, problem };
}
