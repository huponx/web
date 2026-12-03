import type { ItemInput, LineItem } from "../billApi";

// Display-only previews. The server computes the amounts (unit × quantity, no overflow) and the split of a payment; these
// functions follow the same rules so a form can show them before anything is sent.

export const MAX_ITEMS = 20;
export const MAX_QUANTITY = 1000;

/** What the person typed for an item: the quantity as text, so that "" can be typed on the way to "12". */
export interface ItemDraft {
  /** Local only: the key of the row. */
  key: string;
  name: string;
  unit: number | null;
  quantity: string;
  categoryId: string;
}

export const quantityOf = (text: string): number | null => {
  const s = text.trim();
  if (s === "") return 1; // the server reads 0 as 1
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_QUANTITY ? n : null;
};

/** unit × quantity of a draft; 0 while it is not valid yet. */
export function draftAmount(d: ItemDraft): number {
  const q = quantityOf(d.quantity);
  return d.unit && d.unit > 0 && q ? d.unit * q : 0;
}

export const draftTotal = (drafts: ItemDraft[]): number => drafts.reduce((n, d) => n + draftAmount(d), 0);

export const draftValid = (d: ItemDraft): boolean => !!d.name.trim() && !!d.unit && d.unit > 0 && quantityOf(d.quantity) !== null && Number.isSafeInteger(draftAmount(d));

/** True when the list has a row that is not valid (the form must not send it). */
export const draftsInvalid = (drafts: ItemDraft[]): boolean => drafts.length > MAX_ITEMS || drafts.some((d) => !draftValid(d)) || !Number.isSafeInteger(draftTotal(drafts));

export function inputsOf(drafts: ItemDraft[]): ItemInput[] {
  return drafts.map((d) => ({ name: d.name.trim(), unit: d.unit ?? 0, quantity: quantityOf(d.quantity) ?? 1, financeCategoryId: d.categoryId }));
}

export function draftsOf(items: LineItem[], key: () => string): ItemDraft[] {
  return items.map((i) => ({ key: key(), name: i.name, unit: i.unit, quantity: String(i.quantity), categoryId: i.financeCategoryId }));
}

export const itemsTotal = (items: Pick<LineItem, "amount">[]): number => items.reduce((n, i) => n + i.amount, 0);

/** `total` shared by `weights` in proportion, largest remainder: the shares add up to `total` (as the server does it). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((n, w) => n + w, 0);
  const out = weights.map(() => 0);
  if (sum <= 0 || total <= 0) return out;
  const bt = BigInt(total);
  const bs = BigInt(sum);
  const rems = weights.map((w, i) => {
    const prod = bt * BigInt(w);
    out[i] = Number(prod / bs);
    return { i, rem: prod % bs };
  });
  let left = total - out.reduce((n, x) => n + x, 0);
  rems.sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  for (const r of rems) {
    if (left <= 0) break;
    if ((weights[r.i] ?? 0) > 0) {
      out[r.i] = (out[r.i] ?? 0) + 1;
      left -= 1;
    }
  }
  return out;
}

export interface CategoryShare {
  /** Empty: the category of the bill (or the default one). */
  categoryId: string;
  amount: number;
}

/** What a payment of `cash` is filed under at Finance: its shares by category, in the order the items first name them. */
export function splitPreview(cash: number, items: Pick<LineItem, "amount" | "financeCategoryId">[]): CategoryShare[] {
  const shares = allocate(
    cash,
    items.map((i) => i.amount),
  );
  const order: string[] = [];
  const by = new Map<string, number>();
  items.forEach((it, i) => {
    if (!by.has(it.financeCategoryId)) order.push(it.financeCategoryId);
    by.set(it.financeCategoryId, (by.get(it.financeCategoryId) ?? 0) + (shares[i] ?? 0));
  });
  return order.map((categoryId) => ({ categoryId, amount: by.get(categoryId) ?? 0 })).filter((s) => s.amount > 0);
}
