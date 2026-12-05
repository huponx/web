import { useAuth } from "@huponx/auth-client";
import type { AuthClient } from "@huponx/auth-client";
import { listAccounts, listCategories } from "@huponx/finance-client";
import type { Account, Category } from "@huponx/finance-client";
import { useMemo } from "react";

// The billing calls of the gateway (protojson: camelCase, int64 as a string, codes as lowercase strings; see
// protos/billing/v1/billing.proto). Amounts are minor units of the currency of their bill, never added across currencies.

export type Direction = "payable" | "receivable";
export type Visibility = "shared" | "personal";
export type Lifecycle = "active" | "skipped" | "cancelled";
/** The display status the server derives; the web never computes it again. */
export type BillStatus = "upcoming" | "due_today" | "overdue" | "partially_paid" | "settled" | "skipped" | "cancelled";
export type DiscountKind = "fixed" | "percent";
export type Unit = "day" | "week" | "month" | "year";
export type AdjustmentType = "actual_billed" | "discount_percent" | "discount_fixed" | "surcharge" | "waiver" | "correction" | "reversal";
export type SetAmountType = "actual_billed" | "surcharge" | "waiver" | "correction";
export type OperationStatus = "PENDING" | "FINANCE_POSTED" | "COMPLETED" | "FAILED" | "RECONCILIATION_REQUIRED";
export type ReviewReason = "over_amount" | "currency_mismatch" | "account_mismatch" | "amount_mismatch" | "source_mismatch" | "transaction_missing" | "discount_conflict";
export type TemplateStatus = "active" | "paused" | "ended";
export type Tab = "all" | "upcoming" | "due_today" | "overdue" | "paid" | "unpaid";
export type SkipReason = "has_payment" | "operation_in_flight" | "adjusted_by_hand" | "not_active";

export interface Discount {
  kind: DiscountKind;
  /** fixed: minor units; percent: basis points 1..9999. */
  value: number;
}

/** A line item of a bill or a template: unit price × quantity (the server computes `amount`; the web only previews it). */
export interface LineItem {
  id: string;
  name: string;
  unit: number;
  quantity: number;
  amount: number;
  /** Empty: the bill's category. */
  financeCategoryId: string;
}
/** What is sent for an item (the server numbers them in the order of the list). */
export type ItemInput = Pick<LineItem, "name" | "unit" | "quantity" | "financeCategoryId">;

export interface Bill {
  id: string;
  templateId: string;
  periodOn: string;
  direction: Direction;
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  visibility: Visibility;
  ownerId: string;
  assigneeId: string;
  currency: string;
  expected: number;
  /** The obligation after every adjustment. */
  amount: number;
  paid: number;
  /** amount - paid - what operations in flight hold. */
  remaining: number;
  issuedOn: string;
  dueOn: string;
  /** The latest date of a valid payment (YYYY-MM-DD); empty when there is none. */
  lastPaidOn: string;
  /** manual | template | integration. */
  source: string;
  /** The provider an imported bill came from (empty when unknown). */
  sourceLabel: string;
  /** The Finance account the payment form offers first (empty: none). */
  defaultAccountId: string;
  lifecycle: Lifecycle;
  status: BillStatus;
  waived: boolean;
  discount: number;
  needsAttention: number;
  version: string;
  createdAt: string;
  cancelReason: string;
  canWrite: boolean;
  /** The line items (the detail of a bill only; a list has `itemCount`). */
  items: LineItem[];
  itemCount: number;
}

export interface Payment {
  id: string;
  billId: string;
  amount: number;
  paidOn: string;
  method: string;
  reference: string;
  accountId: string;
  financeTransactionId: string;
  state: "valid" | "voided";
  voidReason: "" | "user" | "finance_voided";
  reviewReason: "" | ReviewReason;
  operationId: string;
  createdBy: string;
  createdAt: string;
  discount: number;
}

export interface Adjustment {
  id: string;
  billId: string;
  type: AdjustmentType;
  /** Set: a discount of that payment; empty: of the bill. */
  paymentId: string;
  reversesId: string;
  oldAmount: number;
  newAmount: number;
  delta: number;
  origin: "user" | "template_default" | "template_reprice" | "payment" | "system";
  provisional: boolean;
  supersededAt: string;
  percentBp: number;
  reason: string;
  createdBy: string;
  createdAt: string;
  reversed: boolean;
}

export interface Operation {
  id: string;
  billId: string;
  paymentId: string;
  amount: number;
  discount?: Discount;
  discountMinor: number;
  status: OperationStatus;
  error: string;
  errorReason: string;
  financeTransactionId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Recurrence {
  unit: Unit;
  every: number;
  /** 0 = Sunday .. 6. */
  dayOfWeek: number;
  dayOfMonth: number;
  month: number;
  anchorOn: string;
}

export interface Template {
  id: string;
  direction: Direction;
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  visibility: Visibility;
  ownerId: string;
  assigneeId: string;
  defaultAccountId: string;
  currency: string;
  amount: number;
  defaultDiscount?: Discount;
  recurrence: Recurrence;
  startOn: string;
  endOn: string;
  status: TemplateStatus;
  generatedThrough: string;
  resumeFrom: string;
  version: string;
  canWrite: boolean;
  items: LineItem[];
}

export interface BillDetail {
  bill: Bill;
  payments: Payment[];
  adjustments: Adjustment[];
  operations: Operation[];
}

export interface ReviewItem {
  bill: Bill;
  payment?: Payment;
  operation?: Operation;
}

export interface SideTotals {
  currency: string;
  total: number;
  paid: number;
  remaining: number;
  overdue: number;
  billCount: number;
}

export interface Overview {
  month: string;
  payable: SideTotals[];
  receivable: SideTotals[];
  upcoming: Bill[];
  needsAttention: number;
  today: string;
}

export interface ActivityItem {
  id: string;
  billId: string;
  billName: string;
  actorId: string;
  action: string;
  at: string;
  detail: Record<string, unknown>;
}

interface Totals {
  direction: Direction;
  currency: string;
  total: number;
  paid: number;
}
export interface CategoryTotal extends Totals {
  financeCategoryId: string;
}
export interface TrendPoint extends Totals {
  month: string;
}
export interface MemberTotal extends Totals {
  userId: string;
}
export interface KindTotal {
  kind: "recurring" | "one_time";
  direction: Direction;
  currency: string;
  total: number;
}
export interface DiscountTotal {
  direction: Direction;
  currency: string;
  discount: number;
}
export interface Report {
  month: string;
  payable: SideTotals[];
  receivable: SideTotals[];
  byCategory: CategoryTotal[];
  byKind: KindTotal[];
  trend: TrendPoint[];
  byMember: MemberTotal[];
  discounts: DiscountTotal[];
}

/** Which notifications the workspace sends (off = never sent). */
export interface NotificationSettings {
  /** The reminders of the calendar: due soon, due today, overdue, partially paid. */
  due: boolean;
  /** A bill or a recurring bill was given or handed to a member. */
  assignment: boolean;
  /** A payment needs a decision: restored but not matching, removed in Finance, failed or abandoned. */
  review: boolean;
}
export interface Settings {
  timezone: string;
  notifications: NotificationSettings;
}

export interface RepriceResult {
  billId: string;
  periodOn: string;
  applied: boolean;
  skippedReason: "" | SkipReason;
  oldAmount: number;
  newAmount: number;
}
export interface TemplateUpdate {
  template: Template;
  reprice: RepriceResult[];
  cancelledFuture: number;
}

export interface BillFilter {
  tab?: Tab;
  query?: string;
  financeCategoryId?: string;
  memberId?: string;
  month?: string;
  direction?: Direction | "";
  sort?: "due_on" | "amount";
  descending?: boolean;
  templateId?: string;
  pageSize?: number;
}

export interface BillInput {
  direction: Direction;
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  visibility: Visibility;
  assigneeId: string;
  currency: string;
  /** Ignored when there are items: the amount is their total. */
  amount: number;
  items?: ItemInput[];
  issuedOn: string;
  dueOn: string;
}

export interface BillUpdate {
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  assigneeId: string;
  issuedOn: string;
  dueOn: string;
  visibility?: Visibility;
}

export interface PaymentInput {
  amount: number;
  paidOn: string;
  method: string;
  reference: string;
  /** Empty: not linked to a Finance account. */
  accountId: string;
  discount?: Discount;
  note: string;
}

export type AdjustChange = { kind: "set_amount"; type: SetAmountType; newAmount: number } | { kind: "discount_percent"; percentBp: number } | { kind: "discount_fixed"; amount: number };

export interface TemplateInput {
  direction: Direction;
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  visibility: Visibility;
  assigneeId: string;
  defaultAccountId: string;
  currency: string;
  /** Ignored when there are items: the amount is their total. */
  amount: number;
  items?: ItemInput[];
  defaultDiscount?: Discount;
  recurrence: Omit<Recurrence, "anchorOn">;
  startOn: string;
  endOn: string;
}

export interface TemplatePatch {
  name: string;
  note: string;
  financeCategoryId: string;
  counterparty: string;
  assigneeId: string;
  defaultAccountId: string;
  amount: number;
  /** Absent = the items are unchanged; a list (even an empty one) replaces them, and the amount becomes its total. */
  items?: ItemInput[];
  defaultDiscount?: Discount;
  endOn: string;
  /** Absent = the rule is unchanged. */
  recurrence?: Omit<Recurrence, "anchorOn">;
  repriceOpenInstances: boolean;
  regenerateFuture: boolean;
  /** Only look: return what would change without writing. */
  preview: boolean;
}

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (v: unknown): number => (v === undefined || v === null || v === "" ? 0 : Number(v));
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

const settings = (s: Raw | undefined): Settings => ({
  timezone: str(s?.timezone) || "Asia/Ho_Chi_Minh",
  // the gateway leaves a false boolean out
  notifications: { due: !!s?.notifications?.due, assignment: !!s?.notifications?.assignment, review: !!s?.notifications?.review },
});

const discount = (d: Raw | undefined): Discount | undefined => (d && d.kind ? { kind: d.kind as DiscountKind, value: num(d.value) } : undefined);
const discountBody = (d: Discount | undefined) => (d ? { kind: d.kind, value: String(d.value) } : undefined);

export const lineItem = (i: Raw): LineItem => ({
  id: str(i.id),
  name: str(i.name),
  unit: num(i.unitAmountMinor),
  quantity: num(i.quantity) || 1,
  amount: num(i.amountMinor),
  financeCategoryId: str(i.financeCategoryId),
});
/** The items of a request: int64 as a string, a quantity that the server defaults to 1. */
const itemsBody = (items: ItemInput[]) => items.map((i) => ({ name: i.name, unitAmountMinor: String(i.unit), quantity: i.quantity, financeCategoryId: i.financeCategoryId || undefined }));

export const bill = (b: Raw): Bill => ({
  id: str(b.id),
  templateId: str(b.templateId),
  periodOn: str(b.periodOn),
  direction: (b.direction || "payable") as Direction,
  name: str(b.name),
  note: str(b.note),
  financeCategoryId: str(b.financeCategoryId),
  counterparty: str(b.counterparty),
  visibility: (b.visibility || "shared") as Visibility,
  ownerId: str(b.ownerId),
  assigneeId: str(b.assigneeId),
  currency: str(b.currency),
  expected: num(b.expectedMinor),
  amount: num(b.amountMinor),
  paid: num(b.paidMinor),
  remaining: num(b.remainingMinor),
  issuedOn: str(b.issuedOn),
  dueOn: str(b.dueOn),
  lastPaidOn: str(b.lastPaidOn),
  source: str(b.source) || "manual",
  sourceLabel: str(b.sourceLabel),
  defaultAccountId: str(b.defaultAccountId),
  lifecycle: (b.lifecycle || "active") as Lifecycle,
  status: (b.status || "upcoming") as BillStatus,
  waived: !!b.waived,
  discount: num(b.discountMinor),
  needsAttention: num(b.needsAttentionCount),
  version: String(b.version ?? "1"),
  createdAt: str(b.createdAt),
  cancelReason: str(b.cancelReason),
  canWrite: !!b.canWrite,
  items: list(b.items).map(lineItem),
  itemCount: num(b.itemCount) || list(b.items).length,
});

export const payment = (p: Raw): Payment => ({
  id: str(p.id),
  billId: str(p.billId),
  amount: num(p.amountMinor),
  paidOn: str(p.paidOn),
  method: str(p.method),
  reference: str(p.reference),
  accountId: str(p.accountId),
  financeTransactionId: str(p.financeTransactionId),
  state: p.state === "voided" ? "voided" : "valid",
  voidReason: str(p.voidReason) as Payment["voidReason"],
  reviewReason: str(p.reviewReason) as Payment["reviewReason"],
  operationId: str(p.operationId),
  createdBy: str(p.createdBy),
  createdAt: str(p.createdAt),
  discount: num(p.discountMinor),
});

export const adjustment = (a: Raw): Adjustment => ({
  id: str(a.id),
  billId: str(a.billId),
  type: a.adjustmentType as AdjustmentType,
  paymentId: str(a.paymentId),
  reversesId: str(a.reversesAdjustmentId),
  oldAmount: num(a.oldAmountMinor),
  newAmount: num(a.newAmountMinor),
  delta: num(a.deltaMinor),
  origin: (a.origin || "user") as Adjustment["origin"],
  provisional: !!a.provisional,
  supersededAt: str(a.supersededAt),
  percentBp: num(a.percentBp),
  reason: str(a.reason),
  createdBy: str(a.createdBy),
  createdAt: str(a.createdAt),
  reversed: !!a.reversed,
});

export const operation = (o: Raw): Operation => ({
  id: str(o.id),
  billId: str(o.billId),
  paymentId: str(o.paymentId),
  amount: num(o.amountMinor),
  discount: discount(o.discount),
  discountMinor: num(o.discountMinor),
  status: (o.status || "PENDING") as OperationStatus,
  error: str(o.error),
  errorReason: str(o.errorReason),
  financeTransactionId: str(o.financeTransactionId),
  createdBy: str(o.createdBy),
  createdAt: str(o.createdAt),
  updatedAt: str(o.updatedAt),
});

const recurrence = (r: Raw | undefined): Recurrence => ({
  unit: (r?.unit || "month") as Unit,
  every: num(r?.every) || 1,
  dayOfWeek: num(r?.dayOfWeek),
  dayOfMonth: num(r?.dayOfMonth),
  month: num(r?.month),
  anchorOn: str(r?.anchorOn),
});
const recurrenceBody = (r: Omit<Recurrence, "anchorOn">) => ({ unit: r.unit, every: r.every, dayOfWeek: r.dayOfWeek, dayOfMonth: r.dayOfMonth, month: r.month });

export const template = (t: Raw): Template => ({
  id: str(t.id),
  direction: (t.direction || "payable") as Direction,
  name: str(t.name),
  note: str(t.note),
  financeCategoryId: str(t.financeCategoryId),
  counterparty: str(t.counterparty),
  visibility: (t.visibility || "shared") as Visibility,
  ownerId: str(t.ownerId),
  assigneeId: str(t.assigneeId),
  defaultAccountId: str(t.defaultAccountId),
  currency: str(t.currency),
  amount: num(t.amountMinor),
  defaultDiscount: discount(t.defaultDiscount),
  recurrence: recurrence(t.recurrence),
  startOn: str(t.startOn),
  endOn: str(t.endOn),
  status: (t.status || "active") as TemplateStatus,
  generatedThrough: str(t.generatedThrough),
  resumeFrom: str(t.resumeFrom),
  version: String(t.version ?? "1"),
  canWrite: !!t.canWrite,
  items: list(t.items).map(lineItem),
});

const side = (s: Raw): SideTotals => ({ currency: str(s.currency), total: num(s.totalMinor), paid: num(s.paidMinor), remaining: num(s.remainingMinor), overdue: num(s.overdueMinor), billCount: num(s.billCount) });
const totals = (x: Raw): Totals => ({ direction: x.direction as Direction, currency: str(x.currency), total: num(x.totalMinor), paid: num(x.paidMinor) });

const reviewItem = (r: Raw): ReviewItem => ({ bill: bill(r.bill ?? {}), payment: r.payment ? payment(r.payment) : undefined, operation: r.operation ? operation(r.operation) : undefined });

const q = (params: Record<string, string | number | boolean | undefined>): string => {
  const p = new URLSearchParams();
  // a query string has no bool: the gateway sends it as text, so a flag is the int32 1
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== false) p.set(k, v === true ? "1" : String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

/** The billing calls of one workspace, and the reads of Finance that a bill needs (accounts and categories). */
export function billApi(c: Pick<AuthClient, "api">, ws: string) {
  const base = `/api/billing/workspaces/${encodeURIComponent(ws)}`;
  const get = <T = Raw>(path: string) => c.api<T>("GET", base + path);
  const send = <T = Raw>(method: string, path: string, body: unknown = {}) => c.api<T>(method, base + path, body);
  const enc = encodeURIComponent;
  return {
    // ---- Finance (the source of truth of accounts and categories) ----
    accounts: (): Promise<Account[]> => listAccounts(c, ws),
    categories: (): Promise<Category[]> => listCategories(c, ws),

    // ---- bills ----
    bills: (f: BillFilter, token = "") =>
      get(
        `/bills${q({
          tab: f.tab && f.tab !== "all" ? f.tab : undefined,
          query: f.query,
          financeCategoryId: f.financeCategoryId,
          memberId: f.memberId,
          month: f.month,
          direction: f.direction,
          sort: f.sort,
          descending: f.descending,
          templateId: f.templateId,
          pageSize: f.pageSize ?? 30,
          pageToken: token,
        })}`,
      ).then((r) => ({ items: list(r.bills).map(bill), next: str(r.nextPageToken) })),
    bill: (id: string): Promise<BillDetail> =>
      get(`/bills/${enc(id)}`).then((r) => ({ bill: bill(r.bill ?? {}), payments: list(r.payments).map(payment), adjustments: list(r.adjustments).map(adjustment), operations: list(r.operations).map(operation) })),
    createBill: (key: string, b: BillInput) =>
      send("POST", "/bills", {
        idempotencyKey: key,
        direction: b.direction,
        name: b.name,
        note: b.note || undefined,
        financeCategoryId: b.financeCategoryId || undefined,
        counterparty: b.counterparty || undefined,
        visibility: b.visibility,
        assigneeId: b.assigneeId || undefined,
        currency: b.currency,
        issuedOn: b.issuedOn || undefined,
        dueOn: b.dueOn,
        ...(b.items?.length ? { items: itemsBody(b.items) } : { amountMinor: String(b.amount) }),
      }).then((r) => bill(r.bill ?? {})),
    /** Replaces the items of a bill that has no payment; the amount follows their total. */
    updateBillItems: (id: string, version: string, key: string, items: ItemInput[]) => send("PUT", `/bills/${enc(id)}/items`, { expectedVersion: version, idempotencyKey: key, items: itemsBody(items) }).then((r) => bill(r.bill ?? {})),
    updateBill: (id: string, version: string, key: string, b: BillUpdate) =>
      send("PUT", `/bills/${enc(id)}`, {
        expectedVersion: version,
        idempotencyKey: key,
        name: b.name,
        note: b.note,
        financeCategoryId: b.financeCategoryId,
        counterparty: b.counterparty,
        assigneeId: b.assigneeId,
        issuedOn: b.issuedOn,
        dueOn: b.dueOn,
        visibility: b.visibility,
      }).then((r) => bill(r.bill ?? {})),
    skipBill: (id: string, version: string, key: string, undo: boolean) => send("POST", `/bills/${enc(id)}/skip`, { expectedVersion: version, idempotencyKey: key, undo }).then((r) => bill(r.bill ?? {})),
    cancelBill: (id: string, version: string, key: string, reason: string) => send("POST", `/bills/${enc(id)}/cancel`, { expectedVersion: version, idempotencyKey: key, reason }).then((r) => bill(r.bill ?? {})),

    // ---- payments ----
    recordPayment: (billId: string, key: string, p: PaymentInput) =>
      send("POST", `/bills/${enc(billId)}/payments`, {
        idempotencyKey: key,
        amountMinor: String(p.amount),
        paidOn: p.paidOn,
        method: p.method,
        reference: p.reference || undefined,
        accountId: p.accountId || undefined,
        discount: discountBody(p.discount),
        note: p.note || undefined,
      }).then((r) => ({ operation: operation(r.operation ?? {}), payment: r.payment ? payment(r.payment) : undefined, bill: bill(r.bill ?? {}), replayed: !!r.replayed })),
    voidPayment: (id: string, key: string, reason: string) => send("POST", `/payments/${enc(id)}/void`, { idempotencyKey: key, reason }).then((r) => ({ payment: payment(r.payment ?? {}), bill: bill(r.bill ?? {}) })),
    resolvePayment: (id: string, key: string, decision: "accept" | "reject") => send("POST", `/payments/${enc(id)}/resolve`, { idempotencyKey: key, decision }).then((r) => ({ payment: payment(r.payment ?? {}), bill: bill(r.bill ?? {}) })),
    operations: (status = "", billId = "") => get(`/payment-operations${q({ status, billId })}`).then((r) => list(r.operations).map(operation)),
    reviews: () => get("/reviews").then((r) => list(r.items).map(reviewItem)),

    // ---- adjustments ----
    adjustBill: (billId: string, version: string, key: string, reason: string, change: AdjustChange, replacesId = "") =>
      send("POST", `/bills/${enc(billId)}/adjustments`, {
        expectedVersion: version,
        idempotencyKey: key,
        reason,
        replacesAdjustmentId: replacesId || undefined,
        ...(change.kind === "set_amount"
          ? { setAmount: { adjustmentType: change.type, newAmountMinor: String(change.newAmount) } }
          : change.kind === "discount_percent"
            ? { discountPercent: { percentBp: String(change.percentBp) } }
            : { discountFixed: { amountMinor: String(change.amount) } }),
      }).then((r) => ({ bill: bill(r.bill ?? {}), adjustment: adjustment(r.adjustment ?? {}) })),
    reverseAdjustment: (id: string, version: string, key: string, reason: string) =>
      send("POST", `/adjustments/${enc(id)}/reverse`, { expectedVersion: version, idempotencyKey: key, reason }).then((r) => ({ bill: bill(r.bill ?? {}), adjustment: adjustment(r.adjustment ?? {}) })),

    // ---- templates ----
    templates: (status = "") => get(`/templates${q({ status })}`).then((r) => list(r.templates).map(template)),
    template: (id: string) => get(`/templates/${enc(id)}`).then((r) => template(r.template ?? {})),
    createTemplate: (key: string, t: TemplateInput) =>
      send("POST", "/templates", {
        idempotencyKey: key,
        direction: t.direction,
        name: t.name,
        note: t.note || undefined,
        financeCategoryId: t.financeCategoryId || undefined,
        counterparty: t.counterparty || undefined,
        visibility: t.visibility,
        assigneeId: t.assigneeId || undefined,
        defaultAccountId: t.defaultAccountId || undefined,
        currency: t.currency,
        ...(t.items?.length ? { items: itemsBody(t.items) } : { amountMinor: String(t.amount) }),
        defaultDiscount: discountBody(t.defaultDiscount),
        recurrence: recurrenceBody(t.recurrence),
        startOn: t.startOn,
        endOn: t.endOn || undefined,
      }).then((r) => template(r.template ?? {})),
    updateTemplate: (id: string, version: string, key: string, t: TemplatePatch): Promise<TemplateUpdate> =>
      send("PUT", `/templates/${enc(id)}`, {
        expectedVersion: version,
        idempotencyKey: key,
        name: t.name,
        note: t.note,
        financeCategoryId: t.financeCategoryId,
        counterparty: t.counterparty,
        assigneeId: t.assigneeId,
        defaultAccountId: t.defaultAccountId,
        defaultDiscount: discountBody(t.defaultDiscount),
        unsetDefaultDiscount: !t.defaultDiscount,
        ...(t.items ? { replaceItems: true, items: itemsBody(t.items), ...(t.items.length ? {} : { amountMinor: String(t.amount) }) } : { amountMinor: String(t.amount) }),
        recurrence: t.recurrence ? recurrenceBody(t.recurrence) : undefined,
        endOn: t.endOn || undefined,
        clearEndOn: !t.endOn,
        regenerateFuture: t.regenerateFuture,
        repriceOpenInstances: t.repriceOpenInstances,
        preview: t.preview,
      }).then((r) => ({
        template: template(r.template ?? {}),
        reprice: list(r.reprice).map((x) => ({
          billId: str(x.billId),
          periodOn: str(x.periodOn),
          applied: !!x.applied,
          skippedReason: str(x.skippedReason) as RepriceResult["skippedReason"],
          oldAmount: num(x.oldAmountMinor),
          newAmount: num(x.newAmountMinor),
        })),
        cancelledFuture: num(r.cancelledFuture),
      })),
    pauseTemplate: (id: string, version: string, key: string) => send("POST", `/templates/${enc(id)}/pause`, { expectedVersion: version, idempotencyKey: key }).then((r) => template(r.template ?? {})),
    resumeTemplate: (id: string, version: string, key: string) => send("POST", `/templates/${enc(id)}/resume`, { expectedVersion: version, idempotencyKey: key }).then((r) => template(r.template ?? {})),
    endTemplate: (id: string, version: string, key: string) => send("POST", `/templates/${enc(id)}/end`, { expectedVersion: version, idempotencyKey: key }).then((r) => template(r.template ?? {})),

    // ---- overview, activity, report, settings ----
    overview: (month = ""): Promise<Overview> =>
      get(`/overview${q({ month })}`).then((r) => ({
        month: str(r.month),
        payable: list(r.payable).map(side),
        receivable: list(r.receivable).map(side),
        upcoming: list(r.upcoming).map(bill),
        needsAttention: num(r.needsAttentionCount),
        today: str(r.today),
      })),
    activity: (limit = 10): Promise<ActivityItem[]> =>
      get(`/activity${q({ limit })}`).then((r) =>
        list(r.items).map((i) => {
          let detail: Record<string, unknown> = {};
          try {
            detail = i.detailJson ? (JSON.parse(String(i.detailJson)) as Record<string, unknown>) : {};
          } catch {
            // a detail that is not JSON is only not shown
          }
          return { id: str(i.id), billId: str(i.billId), billName: str(i.billName), actorId: str(i.actorId), action: str(i.action), at: str(i.at), detail };
        }),
      ),
    report: (month: string, trendMonths = 6): Promise<Report> =>
      get(`/report${q({ month, trendMonths })}`).then((r) => ({
        month: str(r.month),
        payable: list(r.payable).map(side),
        receivable: list(r.receivable).map(side),
        byCategory: list(r.byCategory).map((x) => ({ ...totals(x), financeCategoryId: str(x.financeCategoryId) })),
        byKind: list(r.byKind).map((x) => ({ kind: x.kind as KindTotal["kind"], direction: x.direction as Direction, currency: str(x.currency), total: num(x.totalMinor) })),
        trend: list(r.trend).map((x) => ({ ...totals(x), month: str(x.month) })),
        byMember: list(r.byMember).map((x) => ({ ...totals(x), userId: str(x.userId) })),
        discounts: list(r.discounts).map((x) => ({ direction: x.direction as Direction, currency: str(x.currency), discount: num(x.discountMinor) })),
      })),
    settings: (): Promise<Settings> => get("/settings").then((r) => settings(r.settings)),
    /** Changes the time zone, the notification switches (owner or admin only), or both; what is left out stays as it is. */
    updateSettings: (change: { timezone?: string; notifications?: NotificationSettings }): Promise<Settings> => send("PUT", "/settings", change).then((r) => settings(r.settings)),
  };
}

export type BillApi = ReturnType<typeof billApi>;

export function useBillApi(workspaceId: string): BillApi {
  const { client } = useAuth();
  return useMemo(() => billApi(client, workspaceId), [client, workspaceId]);
}
