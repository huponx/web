import { useAuth } from "@huponx/auth-client";
import type { AuthClient } from "@huponx/auth-client";
import { account, category, listCategories } from "@huponx/finance-client";
import type { Account, AccountType, Category, CategoryKind, Visibility } from "@huponx/finance-client";
import { newKey } from "@huponx/ui-kit";
import { useMemo } from "react";

// The finance calls of the gateway (protojson: camelCase, int64 as a string, enums by name). Amounts are minor units of the
// currency of their account; they are never added across currencies.

export { account, category };
export type { Account, AccountType, Category, CategoryKind, Visibility };
export const ACCOUNT_TYPES: AccountType[] = ["cash", "bank", "ewallet", "savings", "other", "credit_card"];
export type TxType = "income" | "expense" | "transfer" | "refund";
export type TxStatus = "posted" | "planned";
export type DebtKind = "lend" | "borrow";
export type DebtStatus = "open" | "overdue" | "settled" | "voided";

/** Which notifications the workspace sends (off = never sent). The user's own preferences per category are courier's. */
export interface NotificationSettings {
  budget: boolean;
  debtDue: boolean;
  accountAccess: boolean;
  memberActivity: boolean;
  plannedDue: boolean;
  savings: boolean;
  installments: boolean;
}

export interface Settings {
  currency: string;
  /** IANA name of the time zone of the workspace: it decides what today is. */
  timezone: string;
  /** ISO country whose days off move an installment date to a working day (guessed until chosen). */
  country: string;
  notifications: NotificationSettings;
}

export interface Split {
  categoryId: string;
  amount: number;
  note?: string;
}

export interface Transaction {
  id: string;
  /** The interest / fee transaction of a debt payment: its payment (empty for any other) and the counterparty of the debt; its note is empty. */
  debtPaymentId: string;
  debtCounterparty: string;
  type: TxType;
  amount: number;
  currency: string;
  occurredOn: string;
  note: string;
  paidBy: string;
  createdBy: string;
  accountId: string;
  fromAccountId: string;
  toAccountId: string;
  maskedFrom: boolean;
  maskedTo: boolean;
  fee: number;
  feeAccountId: string;
  refundOf: string;
  refunded: number;
  splits: Split[];
  voided: boolean;
  /** A planned transaction (dated in the future) has no ledger entries until it is completed. */
  status: TxStatus;
  version: string;
  /** The goals whose money this expense or transfer uses. */
  savingsUses: SavingsUse[];
  /** What created the transaction outside Money (a bill payment: type `BILL_PAYMENT`); undefined for one typed here. */
  source?: TransactionSource;
}

/** The record of another service a transaction is the money of. */
export interface TransactionSource {
  type: string;
  id: string;
}

/** What a goal gave to an expense, a transfer or a debt payment; the name is empty when the caller cannot see the goal. */
export interface SavingsUse {
  goalId: string;
  goalName: string;
  amount: number;
}

/** Asks a create call to use the money of a goal for what it creates. */
export interface SavingsUseInput {
  goalId: string;
  amount: number;
  /** Also confirm the goal is used; releaseUnused then gives back what it still holds. */
  markUsed: boolean;
  releaseUnused: boolean;
}

export interface BudgetLine {
  categoryId: string;
  hasBudget: boolean;
  budget: number;
  effectiveFrom: string;
  spent: number;
  remaining: number;
}

export interface Money {
  currency: string;
  amount: number;
}

export type LoanMethod = "equal_principal" | "flat" | "annuity" | "interest_only";
export type PrepayEffect = "recompute" | "offset";
export type DebtPeriodStatus = "planned" | "partially_paid" | "done" | "cancelled";
export const LOAN_METHODS: LoanMethod[] = ["equal_principal", "flat", "annuity", "interest_only"];

/** A change of the yearly rate (in basis points) of a loan from a day on. */
export interface RateStep {
  effectiveOn: string;
  rateBps: number;
}

/** The terms of a debt paid monthly; the schedule is derived from them and the payments. */
export interface LoanTerms {
  method: LoanMethod;
  rateBps: number;
  termMonths: number;
  firstDueOn: string;
  graceMonths: number;
  periodFee: number;
  prepayFeeBps: number;
  nextBusinessDay: boolean;
  paidPeriods: number;
  prepayMode: PrepayEffect;
  prorateFirstPeriod: boolean;
  payAccountId: string;
  rateSteps: RateStep[];
  /** The balance the bank reports (a loan that existed before the app). */
  openingRemaining?: number;
  fromContract: boolean;
}

export interface DebtPeriod {
  seq: number;
  dueOn: string;
  principal: number;
  interest: number;
  fee: number;
  amountDue: number;
  status: DebtPeriodStatus;
  due: boolean;
  overdue: boolean;
  /** A period of the contract paid before the app. */
  historical: boolean;
  paidPrincipal: number;
}

/** What it costs to settle a loan today. */
export interface PayoffQuote {
  principal: number;
  accruedInterest: number;
  prepayFee: number;
  total: number;
  asOf: string;
}

export interface ScheduleTotals {
  principal: number;
  interest: number;
  fee: number;
  total: number;
}

/** The next thing to pay of an open debt: a period of its loan, else its due date. */
export interface DebtDue {
  debtId: string;
  kind: DebtKind;
  counterparty: string;
  currency: string;
  dueOn: string;
  amountDue: number;
  /** "5/240" for a loan. */
  period: string;
  overdue: boolean;
}

/** The next open period of an active installment plan, on the dashboard. */
export interface InstallmentDue {
  planId: string;
  accountId: string;
  planName: string;
  accountName: string;
  currency: string;
  dueOn: string;
  remaining: number;
  /** "2/6". */
  period: string;
  overdue: boolean;
}

/** The next payment of a card with a payment due day: what it owes apart from its installments. */
export interface CardDue {
  accountId: string;
  accountName: string;
  currency: string;
  dueOn: string;
  regularOwed: number;
  installmentOwed: number;
  /** The day the statement of this payment closed; empty when the card has no statement day. */
  statementOn: string;
  /** The due date is past and the statement is not paid in full. */
  overdue: boolean;
  /** The statement is not closed yet: the amount is what the card owes now. */
  estimated: boolean;
}

export interface Debt {
  id: string;
  kind: DebtKind;
  counterparty: string;
  currency: string;
  principal: number;
  openedOn: string;
  dueOn: string;
  accountId: string;
  note: string;
  outstanding: number;
  principalPaid: number;
  /** Principal paid back before the app (shown only); the original principal is principal + paidBefore. */
  paidBefore: number;
  interest: number;
  fee: number;
  status: DebtStatus;
  version: string;
  /** Set for a debt paid monthly. */
  loan?: LoanTerms;
  /** With a loan, on the detail page: the whole schedule. */
  schedule: DebtPeriod[];
  nextPeriod?: DebtPeriod;
  payoffQuote?: PayoffQuote;
  /** A debt without a loan: move the due date to the next working day. */
  nextBusinessDay: boolean;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  paidOn: string;
  accountId: string;
  principal: number;
  interest: number;
  fee: number;
  total: number;
  note: string;
  voided: boolean;
  savingsUses: SavingsUse[];
  /** The period of the loan this payment was for. */
  scheduleSeq?: number;
  prepayEffect?: PrepayEffect;
}

export interface Entry {
  id: string;
  entryType: string;
  direction: "credit" | "debit";
  amount: number;
  currency: string;
  occurredOn: string;
  reason: string;
  reversed: boolean;
}

export type SavingsPace = "no_deadline" | "on_track" | "behind" | "overdue" | "completed";
export type SavingsStatus = "active" | "completed" | "used" | "archived";

/** What a goal holds on one account. `masked`: the caller cannot see the account (show "private account", never a name or a balance). */
export interface SavingsAllocation {
  accountId: string;
  masked: boolean;
  amount: number;
}

/** A savings goal: a claim on money that sits in real accounts, not an account and not a transaction. */
export interface SavingsGoal {
  id: string;
  name: string;
  note: string;
  currency: string;
  target: number;
  startDate: string;
  targetDate: string;
  monthly: number;
  reminderDay: number;
  visibility: Visibility;
  ownerUserId: string;
  allocated: number;
  percent: number;
  /** What a linear plan would hold today; 0 without a deadline. */
  expected: number;
  pace: SavingsPace;
  underfunded: boolean;
  shortfall: number;
  allocations: SavingsAllocation[];
  canWrite: boolean;
  canManage: boolean;
  completedAt: string;
  /** Set when the goal is used: its money was spent, moved or paid a debt, and the person confirmed it. */
  usedAt: string;
  archived: boolean;
  version: string;
  status: SavingsStatus;
  /** Only for the one who manages the goal. */
  grants: { userId: string; level: "view" | "write" }[];
}

export interface SavingsEntry {
  id: string;
  goalId: string;
  accountId: string;
  accountMasked: boolean;
  /** use / unuse: an expense, a transfer or a debt payment took the money (or gave it back when voided). */
  kind: "contribution" | "withdrawal" | "use" | "unuse";
  amount: number;
  currency: string;
  occurredOn: string;
  note: string;
  createdBy: string;
  createdAt: string;
  /** The expense or transfer, or the debt payment, of a use or an unuse. */
  transactionId: string;
  debtPaymentId: string;
  /** The withdrawal made when the goal was marked as used, for the part that was not used. */
  closing: boolean;
}

export interface SavingsMonth {
  month: string;
  contributed: number;
  withdrawn: number;
  net: number;
  /** Income of the month in the workspace currency; the savings rate is net / income, computed here. */
  income: number;
}

export interface SavingsReport {
  currency: string;
  allocated: Money[];
  months: SavingsMonth[];
  active: number;
  onTrack: number;
  behind: number;
  overdue: number;
  completed: number;
  underfunded: number;
  recent: SavingsEntry[];
}

export type PlanType = "bank_conversion" | "merchant";
export type CollectionMethod = "full_upfront" | "monthly_charges";
export type FeeTreatment = "charged_to_card" | "paid_from_bank" | "included_in_installment";
export type PlanStatus = "active" | "settled" | "cancelled";
export type PeriodStatus = "planned" | "charged" | "partially_paid" | "paid" | "waived" | "cancelled";

/** The part of a transfer (bank -> card) that pays a period. */
export interface InstallmentAllocation {
  id: string;
  periodId: string;
  transactionId: string;
  amount: number;
}

export interface InstallmentPeriod {
  id: string;
  planId: string;
  seq: number;
  dueOn: string;
  principal: number;
  interest: number;
  fee: number;
  amountDue: number;
  paid: number;
  waived: number;
  /** Still to pay: only for a period that is open. */
  remaining: number;
  status: PeriodStatus;
  /** Flags derived from the due date; the status stays the stored one. */
  due: boolean;
  overdue: boolean;
  /** Paid before the app (an imported plan): no payment rows, no entries. */
  historical: boolean;
  chargedOn: string;
  chargeTransactionId: string;
  allocations: InstallmentAllocation[];
}

export interface InstallmentSettlement {
  settledOn: string;
  principalSettled: number;
  principalWaived: number;
  interestBilled: number;
  interestWaived: number;
  fee: number;
  feeTreatment: FeeTreatment;
  actual: number;
  /** What a balance adjustment of the card would need: the forgiven principal is not in the ledger. */
  balanceAdjustmentNeeded: number;
  canUndo: boolean;
}

/** An installment plan: metadata and a schedule. It never moves a balance; only the transfers and expenses it links do. */
export interface InstallmentPlan {
  id: string;
  accountId: string;
  chargeAccountId: string;
  planType: PlanType;
  collectionMethod: CollectionMethod | "";
  name: string;
  currency: string;
  principal: number;
  interestTotal: number;
  fee: number;
  feeTreatment: FeeTreatment | "";
  count: number;
  firstDueOn: string;
  /** A due date on a weekly day off or a holiday is moved to the next working day. */
  nextBusinessDay: boolean;
  /** Set by an update that recomputed dates: the calendar has no days for a year of the schedule. */
  calendarIncomplete?: boolean;
  originalTransactionId: string;
  imported: boolean;
  paidCountAtImport: number;
  status: PlanStatus;
  note: string;
  version: string;
  progressDone: number;
  remainingPrincipal: number;
  nextDueOn: string;
  nextDue: number;
  overdueCount: number;
  periods: InstallmentPeriod[];
  settlement?: InstallmentSettlement;
}

/** What a card owes, split into the installments and the rest (total = the balance). */
export interface InstallmentOverview {
  plans: InstallmentPlan[];
  installmentOwed: number;
  regularOwed: number;
  totalOwed: number;
  creditLimit: number;
  available: number;
  futureCommitted: number;
}

export interface LinkableTransfer {
  transactionId: string;
  occurredOn: string;
  fromAccountId: string;
  amount: number;
  allocated: number;
  unallocated: number;
  note: string;
}

export interface SettlementPreview {
  remainingPrincipal: number;
  remainingFutureInterest: number;
  openPeriodCount: number;
  chargedUnpaid: number;
}

export interface NewInstallmentPlan {
  key: string;
  accountId: string;
  planType: PlanType;
  collection?: CollectionMethod;
  chargeAccountId?: string;
  name: string;
  principal: number;
  interestTotal?: number;
  fee?: number;
  feeTreatment?: FeeTreatment;
  feeAccountId?: string;
  count: number;
  firstDueOn: string;
  nextBusinessDay?: boolean;
  originalTransactionId?: string;
  createPurchase?: { categoryId: string; date: string };
  imported?: boolean;
  paidCount?: number;
  remainingPrincipal?: number;
  note?: string;
}

export interface InstallmentSettle {
  key: string;
  settledOn: string;
  principalSettled: number;
  interestBilled: number;
  interestWaived: number;
  fee: number;
  feeTreatment: "charged_to_card" | "paid_from_bank";
  actual: number;
  create?: { fundingAccountId: string; paidOn: string };
  existingTransactionId?: string;
}

export interface Ranked {
  id: string;
  amount: number;
}

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (v: unknown): number => (v === undefined || v === null || v === "" ? 0 : Number(v));
const lower = (v: unknown, prefix: string): string =>
  String(v ?? "")
    .replace(prefix, "")
    .toLowerCase();

const split = (s: Raw): Split => ({ categoryId: s.categoryId ?? "", amount: num(s.amountMinor), note: s.note });
const savingsUse = (u: Raw): SavingsUse => ({ goalId: u.goalId ?? "", goalName: u.goalName ?? "", amount: num(u.amountMinor) });
const savingsUseBody = (u: SavingsUseInput | undefined) => (u ? { goalId: u.goalId, amountMinor: String(u.amount), markUsed: u.markUsed, releaseUnused: u.releaseUnused } : undefined);
export const transaction = (t: Raw): Transaction => ({
  id: t.id ?? "",
  debtPaymentId: t.debtPaymentId ?? "",
  debtCounterparty: t.debtCounterparty ?? "",
  type: lower(t.type, "TRANSACTION_TYPE_") as TxType,
  amount: num(t.amountMinor),
  currency: t.currency ?? "VND",
  occurredOn: t.occurredOn ?? "",
  note: t.note ?? "",
  paidBy: t.paidBy ?? "",
  createdBy: t.createdBy ?? "",
  accountId: t.accountId ?? "",
  fromAccountId: t.fromAccountId ?? "",
  toAccountId: t.toAccountId ?? "",
  maskedFrom: !!t.maskedFrom,
  maskedTo: !!t.maskedTo,
  fee: num(t.feeMinor),
  feeAccountId: t.feeAccountId ?? "",
  refundOf: t.refundOfTransactionId ?? "",
  refunded: num(t.refundedMinor),
  splits: (t.splits ?? []).map(split),
  voided: !!t.voided,
  status: lower(t.status, "TRANSACTION_STATUS_") === "planned" ? "planned" : "posted",
  version: String(t.version ?? "1"),
  savingsUses: ((t.savingsUses ?? []) as Raw[]).map(savingsUse),
  source: t.source?.type ? { type: String(t.source.type), id: String(t.source.id ?? "") } : undefined,
});
const budgetLine = (l: Raw): BudgetLine => ({
  categoryId: l?.categoryId ?? "",
  hasBudget: !!l?.hasBudget,
  budget: num(l?.budgetMinor),
  effectiveFrom: l?.effectiveFrom ?? "",
  spent: num(l?.spentMinor),
  remaining: num(l?.remainingMinor),
});
const money = (list: Raw[] | undefined): Money[] => (list ?? []).map((m) => ({ currency: m.currency ?? "", amount: num(m.amountMinor) }));
const ranked = (list: Raw[] | undefined): Ranked[] => (list ?? []).map((r) => ({ id: r.id ?? "", amount: num(r.amountMinor) }));
const rateStep = (r: Raw): RateStep => ({ effectiveOn: r.effectiveOn ?? "", rateBps: num(r.rateBps) });
const loanTerms = (l: Raw): LoanTerms => ({
  method: (lower(l.method, "LOAN_METHOD_") || "equal_principal") as LoanMethod,
  rateBps: num(l.rateBps),
  termMonths: num(l.termMonths),
  firstDueOn: l.firstDueOn ?? "",
  graceMonths: num(l.graceMonths),
  periodFee: num(l.periodFeeMinor),
  prepayFeeBps: num(l.prepayFeeBps),
  nextBusinessDay: !!l.nextBusinessDay,
  paidPeriods: num(l.paidPeriods),
  prepayMode: (lower(l.prepayMode, "PREPAY_EFFECT_") || "recompute") as PrepayEffect,
  prorateFirstPeriod: !!l.prorateFirstPeriod,
  payAccountId: l.payAccountId ?? "",
  rateSteps: ((l.rateSteps ?? []) as Raw[]).map(rateStep),
  openingRemaining: l.openingRemainingMinor === undefined || l.openingRemainingMinor === null ? undefined : num(l.openingRemainingMinor),
  fromContract: !!l.fromContract,
});
const loanBody = (l: LoanTerms) => ({
  method: `LOAN_METHOD_${l.method.toUpperCase()}`,
  rateBps: l.rateBps,
  termMonths: l.termMonths,
  firstDueOn: l.firstDueOn,
  graceMonths: l.graceMonths || undefined,
  periodFeeMinor: l.periodFee ? String(l.periodFee) : undefined,
  prepayFeeBps: l.prepayFeeBps || undefined,
  nextBusinessDay: l.nextBusinessDay || undefined,
  paidPeriods: l.paidPeriods || undefined,
  prepayMode: `PREPAY_EFFECT_${l.prepayMode.toUpperCase()}`,
  prorateFirstPeriod: l.prorateFirstPeriod || undefined,
  payAccountId: l.payAccountId || undefined,
  rateSteps: l.rateSteps.length ? l.rateSteps.map((r) => ({ effectiveOn: r.effectiveOn, rateBps: r.rateBps })) : undefined,
  openingRemainingMinor: l.openingRemaining === undefined ? undefined : String(l.openingRemaining),
  fromContract: l.fromContract || undefined,
});
const debtPeriod = (p: Raw): DebtPeriod => ({
  seq: num(p.seq),
  dueOn: p.dueOn ?? "",
  principal: num(p.principalMinor),
  interest: num(p.interestMinor),
  fee: num(p.feeMinor),
  amountDue: num(p.amountDueMinor),
  status: (lower(p.status, "DEBT_PERIOD_STATUS_") || "planned") as DebtPeriodStatus,
  due: !!p.due,
  overdue: !!p.overdue,
  historical: !!p.historical,
  paidPrincipal: num(p.paidPrincipalMinor),
});
const payoffQuote = (q: Raw): PayoffQuote => ({ principal: num(q.principalMinor), accruedInterest: num(q.accruedInterestMinor), prepayFee: num(q.prepayFeeMinor), total: num(q.totalMinor), asOf: q.asOf ?? "" });
const scheduleTotals = (t: Raw | undefined): ScheduleTotals => ({ principal: num(t?.principalMinor), interest: num(t?.interestMinor), fee: num(t?.feeMinor), total: num(t?.totalMinor) });
const installmentDue = (d: Raw): InstallmentDue => ({
  planId: d.planId ?? "",
  accountId: d.accountId ?? "",
  planName: d.planName ?? "",
  accountName: d.accountName ?? "",
  currency: d.currency ?? "VND",
  dueOn: d.dueOn ?? "",
  remaining: num(d.remainingMinor),
  period: d.period ?? "",
  overdue: !!d.overdue,
});

const cardDue = (d: Raw): CardDue => ({
  accountId: d.accountId ?? "",
  accountName: d.accountName ?? "",
  currency: d.currency ?? "VND",
  dueOn: d.dueOn ?? "",
  regularOwed: num(d.regularOwedMinor),
  installmentOwed: num(d.installmentOwedMinor),
  statementOn: d.statementOn ?? "",
  overdue: !!d.overdue,
  estimated: !!d.estimated,
});

const debtDue = (d: Raw): DebtDue => ({
  debtId: d.debtId ?? "",
  kind: lower(d.kind, "DEBT_KIND_") as DebtKind,
  counterparty: d.counterparty ?? "",
  currency: d.currency ?? "VND",
  dueOn: d.dueOn ?? "",
  amountDue: num(d.amountDueMinor),
  period: d.period ?? "",
  overdue: !!d.overdue,
});
export const debt = (d: Raw): Debt => ({
  id: d.id ?? "",
  kind: lower(d.kind, "DEBT_KIND_") as DebtKind,
  counterparty: d.counterparty ?? "",
  currency: d.currency ?? "VND",
  principal: num(d.principalMinor),
  openedOn: d.openedOn ?? "",
  dueOn: d.dueOn ?? "",
  accountId: d.accountId ?? "",
  note: d.note ?? "",
  outstanding: num(d.outstandingMinor),
  principalPaid: num(d.principalPaidMinor),
  paidBefore: num(d.paidBeforeMinor),
  interest: num(d.interestMinor),
  fee: num(d.feeMinor),
  status: lower(d.status, "DEBT_STATUS_") as DebtStatus,
  version: String(d.version ?? "1"),
  loan: d.loan && d.loan.termMonths ? loanTerms(d.loan) : undefined,
  schedule: ((d.schedule ?? []) as Raw[]).map(debtPeriod),
  nextPeriod: d.nextPeriod?.seq ? debtPeriod(d.nextPeriod) : undefined,
  payoffQuote: d.payoffQuote ? payoffQuote(d.payoffQuote) : undefined,
  nextBusinessDay: !!d.nextBusinessDay,
});
const payment = (p: Raw): DebtPayment => ({
  id: p.id ?? "",
  debtId: p.debtId ?? "",
  paidOn: p.paidOn ?? "",
  accountId: p.accountId ?? "",
  principal: num(p.principalMinor),
  interest: num(p.interestMinor),
  fee: num(p.feeMinor),
  total: num(p.totalMinor),
  note: p.note ?? "",
  voided: !!p.voided,
  savingsUses: ((p.savingsUses ?? []) as Raw[]).map(savingsUse),
  scheduleSeq: p.scheduleSeq === undefined || p.scheduleSeq === null ? undefined : num(p.scheduleSeq),
  prepayEffect: ["recompute", "offset"].includes(lower(p.prepayEffect, "PREPAY_EFFECT_")) ? (lower(p.prepayEffect, "PREPAY_EFFECT_") as PrepayEffect) : undefined,
});
const entry = (e: Raw): Entry => ({
  id: e.id ?? "",
  entryType: lower(e.entryType, "ENTRY_TYPE_"),
  direction: String(e.direction).includes("CREDIT") ? "credit" : "debit",
  amount: num(e.amountMinor),
  currency: e.currency ?? "",
  occurredOn: e.occurredOn ?? "",
  reason: e.reason ?? "",
  reversed: !!e.reversed,
});

export const savingsGoal = (g: Raw): SavingsGoal => ({
  id: g.id ?? "",
  name: g.name ?? "",
  note: g.note ?? "",
  currency: g.currency ?? "VND",
  target: num(g.targetMinor),
  startDate: g.startDate ?? "",
  targetDate: g.targetDate ?? "",
  monthly: num(g.monthlyMinor),
  reminderDay: num(g.reminderDay),
  visibility: lower(g.visibility, "ACCOUNT_VISIBILITY_") as Visibility,
  ownerUserId: g.ownerUserId ?? "",
  allocated: num(g.allocatedMinor),
  percent: num(g.percent),
  expected: num(g.expectedMinor),
  pace: (lower(g.pace, "SAVINGS_PACE_") || "no_deadline") as SavingsPace,
  underfunded: !!g.underfunded,
  shortfall: num(g.shortfallMinor),
  allocations: ((g.allocations ?? []) as Raw[]).map((x) => ({ accountId: (x.accountId ?? "") as string, masked: !!x.masked, amount: num(x.amountMinor) })),
  canWrite: !!g.canWrite,
  canManage: !!g.canManage,
  completedAt: g.completedAt ?? "",
  usedAt: g.usedAt ?? "",
  archived: !!g.archived,
  version: String(g.version ?? "1"),
  status: (lower(g.status, "SAVINGS_STATUS_") || "active") as SavingsStatus,
  grants: ((g.grants ?? []) as Raw[]).map((x) => ({ userId: x.userId as string, level: lower(x.level, "ACCESS_LEVEL_") as "view" | "write" })),
});
export const savingsEntry = (e: Raw): SavingsEntry => ({
  id: e.id ?? "",
  goalId: e.goalId ?? "",
  accountId: e.accountId ?? "",
  accountMasked: !!e.accountMasked,
  kind: (["withdrawal", "use", "unuse"].find((k) => k === lower(e.kind, "SAVINGS_ENTRY_KIND_")) ?? "contribution") as SavingsEntry["kind"],
  amount: num(e.amountMinor),
  currency: e.currency ?? "",
  occurredOn: e.occurredOn ?? "",
  note: e.note ?? "",
  createdBy: e.createdBy ?? "",
  createdAt: e.createdAt ?? "",
  transactionId: e.transactionId ?? "",
  debtPaymentId: e.debtPaymentId ?? "",
  closing: !!e.closing,
});

const feeTreatment = (v: unknown): FeeTreatment => lower(v, "INSTALLMENT_FEE_TREATMENT_") as FeeTreatment;
const allocation = (a: Raw): InstallmentAllocation => ({ id: a.id ?? "", periodId: a.periodId ?? "", transactionId: a.transactionId ?? "", amount: num(a.amountMinor) });
const period = (p: Raw): InstallmentPeriod => ({
  id: p.id ?? "",
  planId: p.planId ?? "",
  seq: num(p.seq),
  dueOn: p.dueOn ?? "",
  principal: num(p.principalMinor),
  interest: num(p.interestMinor),
  fee: num(p.feeMinor),
  amountDue: num(p.amountDueMinor),
  paid: num(p.paidMinor),
  waived: num(p.waivedMinor),
  remaining: num(p.remainingMinor),
  status: lower(p.status, "INSTALLMENT_PERIOD_STATUS_") as PeriodStatus,
  due: !!p.due,
  overdue: !!p.overdue,
  historical: !!p.historical,
  chargedOn: p.chargedOn ?? "",
  chargeTransactionId: p.chargeTransactionId ?? "",
  allocations: ((p.allocations ?? []) as Raw[]).map(allocation),
});
const settlement = (s: Raw): InstallmentSettlement => ({
  settledOn: s.settledOn ?? "",
  principalSettled: num(s.principalSettledMinor),
  principalWaived: num(s.principalWaivedMinor),
  interestBilled: num(s.interestBilledMinor),
  interestWaived: num(s.interestWaivedMinor),
  fee: num(s.feeMinor),
  feeTreatment: feeTreatment(s.feeTreatment),
  actual: num(s.actualSettlementMinor),
  balanceAdjustmentNeeded: num(s.balanceAdjustmentNeededMinor),
  canUndo: !!s.canUndo,
});
export const installmentPlan = (p: Raw): InstallmentPlan => ({
  id: p.id ?? "",
  accountId: p.accountId ?? "",
  chargeAccountId: p.chargeAccountId ?? "",
  planType: lower(p.planType, "INSTALLMENT_PLAN_TYPE_") as PlanType,
  // a bank conversion has none: the server sends UNSPECIFIED, which is "no method", not a method called "unspecified"
  collectionMethod: lower(p.collectionMethod, "INSTALLMENT_COLLECTION_METHOD_").replace("unspecified", "") as CollectionMethod | "",
  name: p.name ?? "",
  currency: p.currency ?? "VND",
  principal: num(p.principalMinor),
  interestTotal: num(p.interestTotalMinor),
  fee: num(p.feeMinor),
  feeTreatment: p.feeTreatment ? feeTreatment(p.feeTreatment) : "",
  count: num(p.installmentCount),
  firstDueOn: p.firstDueOn ?? "",
  nextBusinessDay: !!p.nextBusinessDay,
  originalTransactionId: p.originalTransactionId ?? "",
  imported: !!p.imported,
  paidCountAtImport: num(p.paidCountAtImport),
  status: lower(p.status, "INSTALLMENT_PLAN_STATUS_") as PlanStatus,
  note: p.note ?? "",
  version: String(p.version ?? "1"),
  progressDone: num(p.progressDone),
  remainingPrincipal: num(p.remainingPrincipalMinor),
  nextDueOn: p.nextDueOn ?? "",
  nextDue: num(p.nextDueMinor),
  overdueCount: num(p.overdueCount),
  periods: ((p.periods ?? []) as Raw[]).map(period),
  settlement: p.settlement?.id || p.settlement?.settledOn ? settlement(p.settlement) : undefined,
});
const linkable = (t: Raw): LinkableTransfer => ({
  transactionId: t.transactionId ?? "",
  occurredOn: t.occurredOn ?? "",
  fromAccountId: t.fromAccountId ?? "",
  amount: num(t.amountMinor),
  allocated: num(t.allocatedMinor),
  unallocated: num(t.unallocatedMinor),
  note: t.note ?? "",
});

const accessLevel = (v: "view" | "write") => `ACCESS_LEVEL_${v.toUpperCase()}`;

export interface MovePreview {
  /** The accounts that move together: the requested one first, then the ones pulled in by a transfer, a refund or a debt. */
  group: { accountId: string; name: string; currency: string; reason: "requested" | "transfer" | "refund" | "debt"; viaAccountId: string }[];
  blockers: { code: string; accountId: string; message: string }[];
  counts: { transactions: number; ledgerEntries: number; debts: number; payments: number };
  categories: { categoryId: string; name: string; kind: CategoryKind; action: "key" | "name" | "create"; targetCategoryId: string }[];
  droppedGrants: { accountId: string; userId: string }[];
  currencies: string[];
  targetFamily: boolean;
  targetManager: boolean;
}

const moveCounts = (c: Raw | undefined) => ({ transactions: num(c?.transactions), ledgerEntries: num(c?.ledgerEntries), debts: num(c?.debts), payments: num(c?.payments) });

export { newKey };

const q = (params: Record<string, string | number | boolean | undefined>): string => {
  const p = new URLSearchParams();
  // a query string has no bool: the gateway sends it as text, so a flag is the int32 1
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== false) p.set(k, v === true ? "1" : String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export interface TxFilter {
  month?: string;
  type?: TxType | "";
  status?: TxStatus | "";
  accountId?: string;
  categoryId?: string;
  memberId?: string;
  query?: string;
}

/** The finance calls of one workspace. */
export function financeApi(c: AuthClient, ws: string) {
  const base = `/api/finance/workspaces/${encodeURIComponent(ws)}`;
  const get = <T = Raw>(path: string) => c.api<T>("GET", base + path);
  const send = <T = Raw>(method: string, path: string, body: unknown = {}) => c.api<T>(method, base + path, body);
  const enc = encodeURIComponent;
  return {
    accounts: (includeArchived = false) => get(`/accounts${q({ includeArchived })}`).then((r) => ({ accounts: (r.accounts ?? []).map(account) as Account[], assets: money(r.assets), liabilities: money(r.liabilities) })),
    account: (id: string) => get(`/accounts/${enc(id)}`).then((r) => account(r.account)),
    accountSummary: (id: string, month: string) =>
      get(`/accounts/${enc(id)}/summary${q({ month })}`).then((r) => ({
        account: account(r.account),
        income: num(r.incomeMinor),
        expense: num(r.expenseMinor),
        net: num(r.netMinor),
        transfersIn: num(r.transfersInMinor),
        transfersOut: num(r.transfersOutMinor),
        adjustments: num(r.adjustmentsMinor),
      })),
    entries: (id: string, token: string, includeVoided: boolean) =>
      get(`/accounts/${enc(id)}/entries${q({ pageToken: token, includeVoided, pageSize: 30 })}`).then((r) => ({ items: (r.entries ?? []).map(entry) as Entry[], next: (r.nextPageToken ?? "") as string })),
    createAccount: (a: {
      key: string;
      name: string;
      type: AccountType;
      currency?: string;
      opening: number;
      openedOn?: string;
      creditLimit?: number;
      /** A card only: 1..31, 0 or absent = not set. */
      paymentDueDay?: number;
      paymentDueNextBusinessDay?: boolean;
      /** A card with a payment due day: 1..31 and the offset in days (-7..7); 0 or absent = no statement day. */
      statementDay?: number;
      statementOffsetDays?: number;
      visibility: Visibility;
      includeInOverview: boolean;
      grants?: { userId: string; level: "view" | "write" }[];
    }) =>
      send("POST", "/accounts", {
        idempotencyKey: a.key,
        name: a.name,
        type: `ACCOUNT_TYPE_${a.type.toUpperCase()}`,
        currency: a.currency || undefined,
        openingBalanceMinor: String(a.opening),
        openedOn: a.openedOn || undefined,
        creditLimitMinor: a.creditLimit ? String(a.creditLimit) : undefined,
        paymentDueDay: a.paymentDueDay || undefined,
        paymentDueNextBusinessDay: a.paymentDueDay ? !!a.paymentDueNextBusinessDay : undefined,
        statementDay: a.paymentDueDay && a.statementDay ? a.statementDay : undefined,
        statementOffsetDays: a.paymentDueDay && a.statementDay && a.statementOffsetDays ? a.statementOffsetDays : undefined,
        visibility: `ACCOUNT_VISIBILITY_${a.visibility.toUpperCase()}`,
        includeInOverview: a.includeInOverview,
        grants: a.visibility === "restricted" ? (a.grants ?? []).map((g) => ({ userId: g.userId, level: accessLevel(g.level) })) : undefined,
      }).then((r) => account(r.account)),
    /** `due`: the payment due day of a card (0 clears it); absent keeps what the card has. */
    updateAccount: (id: string, version: string, name: string, creditLimit: number, type?: AccountType, due?: { day: number; nextBusinessDay: boolean; statementDay: number; statementOffsetDays: number }) =>
      send("PUT", `/accounts/${enc(id)}`, {
        expectedVersion: version,
        name,
        creditLimitMinor: String(creditLimit),
        ...(type ? { type: `ACCOUNT_TYPE_${type.toUpperCase()}` } : {}),
        ...(due
          ? { paymentDueDay: due.day, paymentDueNextBusinessDay: due.day > 0 && due.nextBusinessDay, statementDay: due.day > 0 ? due.statementDay : 0, statementOffsetDays: due.day > 0 && due.statementDay > 0 ? due.statementOffsetDays : 0 }
          : {}),
      }).then((r) => account(r.account)),
    adjust: (id: string, key: string, real: number, reason: string) => send("POST", `/accounts/${enc(id)}/adjust`, { idempotencyKey: key, realBalanceMinor: String(real), reason }).then((r) => account(r.account)),
    accountAccess: (id: string) =>
      get(`/accounts/${enc(id)}/access`).then((r) => ({
        visibility: lower(r.visibility, "ACCOUNT_VISIBILITY_") as Visibility,
        includeInOverview: !!r.includeInOverview,
        grants: ((r.grants ?? []) as Raw[]).map((g) => ({ userId: g.userId as string, level: lower(g.level, "ACCESS_LEVEL_") as "view" | "write" })),
      })),
    setAccess: (id: string, version: string, visibility: Visibility, includeInOverview: boolean, grants: { userId: string; level: "view" | "write" }[]) =>
      send("PUT", `/accounts/${enc(id)}/access`, {
        expectedVersion: version,
        visibility: `ACCOUNT_VISIBILITY_${visibility.toUpperCase()}`,
        includeInOverview,
        grants: grants.map((g) => ({ userId: g.userId, level: accessLevel(g.level) })),
      }).then((r) => account(r.account)),
    archiveAccount: (id: string) => send("POST", `/accounts/${enc(id)}/archive`),
    restoreAccount: (id: string) => send("POST", `/accounts/${enc(id)}/restore`),
    deleteAccount: (id: string) => send("DELETE", `/accounts/${enc(id)}`),
    previewAccountMove: (target: string, accountIds: string[]): Promise<MovePreview> =>
      send("POST", "/accounts/move/preview", { targetWorkspaceId: target, accountIds }).then((r) => ({
        group: ((r.group ?? []) as Raw[]).map((g) => ({
          accountId: g.accountId as string,
          name: (g.name ?? "") as string,
          currency: (g.currency ?? "") as string,
          reason: g.reason as MovePreview["group"][number]["reason"],
          viaAccountId: (g.viaAccountId ?? "") as string,
        })),
        blockers: ((r.blockers ?? []) as Raw[]).map((b) => ({ code: b.code as string, accountId: (b.accountId ?? "") as string, message: (b.message ?? "") as string })),
        counts: moveCounts(r.counts),
        categories: ((r.categories ?? []) as Raw[]).map((c) => ({
          categoryId: c.categoryId as string,
          name: c.name as string,
          kind: lower(c.kind, "CATEGORY_KIND_") as CategoryKind,
          action: c.action as "key" | "name" | "create",
          targetCategoryId: (c.targetCategoryId ?? "") as string,
        })),
        droppedGrants: ((r.droppedGrants ?? []) as Raw[]).map((g) => ({ accountId: g.accountId as string, userId: g.userId as string })),
        currencies: (r.currencies ?? []) as string[],
        targetFamily: !!r.targetFamily,
        targetManager: !!r.targetManager,
      })),
    moveAccounts: (m: { key: string; target: string; accountIds: string[]; visibility: Visibility; includeInOverview: boolean }) =>
      send("POST", "/accounts/move", {
        idempotencyKey: m.key,
        targetWorkspaceId: m.target,
        accountIds: m.accountIds,
        visibility: `ACCOUNT_VISIBILITY_${m.visibility.toUpperCase()}`,
        includeInOverview: m.includeInOverview,
      }).then((r) => ({ accounts: (r.accounts ?? []).map(account) as Account[], counts: moveCounts(r.counts) })),

    categories: (includeArchived = false) => listCategories(c, ws, includeArchived),
    createCategory: (kind: CategoryKind, name: string, names: Record<string, string> = {}, icon = "", colour = "") =>
      send("POST", "/categories", { kind: `CATEGORY_KIND_${kind.toUpperCase()}`, name, names, icon, colour }).then((r) => category(r.category)),
    updateCategory: (id: string, version: string, name: string, names: Record<string, string> = {}, icon = "", colour = "") =>
      send("PUT", `/categories/${enc(id)}`, { expectedVersion: version, name, names, icon, colour }).then((r) => category(r.category)),
    archiveCategory: (id: string) => send("POST", `/categories/${enc(id)}/archive`),
    restoreCategory: (id: string) => send("POST", `/categories/${enc(id)}/restore`),
    deleteCategory: (id: string) => send("DELETE", `/categories/${enc(id)}`),
    mergeCategory: (id: string, into: string) => send("POST", `/categories/${enc(id)}/merge`, { intoCategoryId: into }),

    transactions: (f: TxFilter, token: string) =>
      get(
        `/transactions${q({
          month: f.month,
          type: f.type ? `TRANSACTION_TYPE_${f.type.toUpperCase()}` : undefined,
          accountId: f.accountId,
          categoryId: f.categoryId,
          memberId: f.memberId,
          query: f.query,
          pageToken: token,
          pageSize: 30,
          status: f.status ? `TRANSACTION_STATUS_${f.status.toUpperCase()}` : undefined,
        })}`,
      ).then((r) => ({ items: (r.transactions ?? []).map(transaction) as Transaction[], next: (r.nextPageToken ?? "") as string })),
    transaction: (id: string) => get(`/transactions/${enc(id)}`).then((r) => transaction(r.transaction)),
    createTransaction: (t: { key: string; type: "income" | "expense"; accountId: string; amount: number; date: string; note: string; paidBy?: string; splits: Split[]; savingsUse?: SavingsUseInput }) =>
      send("POST", "/transactions", {
        savingsUse: savingsUseBody(t.savingsUse),
        idempotencyKey: t.key,
        type: `TRANSACTION_TYPE_${t.type.toUpperCase()}`,
        accountId: t.accountId,
        amountMinor: String(t.amount),
        occurredOn: t.date,
        note: t.note,
        paidBy: t.paidBy || undefined,
        splits: t.splits.map((s) => ({ categoryId: s.categoryId, amountMinor: String(s.amount) })),
      }).then((r) => transaction(r.transaction)),
    updateTransaction: (t: Transaction, patch: { accountId: string; amount: number; date: string; note: string; paidBy: string; splits: Split[] }) =>
      send("PUT", `/transactions/${enc(t.id)}`, {
        expectedVersion: t.version,
        accountId: patch.accountId,
        amountMinor: String(patch.amount),
        occurredOn: patch.date,
        note: patch.note,
        paidBy: patch.paidBy,
        splits: patch.splits.map((s) => ({ categoryId: s.categoryId, amountMinor: String(s.amount) })),
      }).then((r) => transaction(r.transaction)),
    deleteTransaction: (id: string) => send("DELETE", `/transactions/${enc(id)}`),
    undoTransaction: (id: string) => send("POST", `/transactions/${enc(id)}/undo`),
    /** Posts a planned transaction with the confirmed amount, account (or the two accounts of a transfer), date and note. */
    completeTransaction: (t: Transaction, c: { key: string; accountId?: string; fromAccountId?: string; toAccountId?: string; amount: number; date: string; note: string }) =>
      send("POST", `/transactions/${enc(t.id)}/complete`, {
        idempotencyKey: c.key,
        expectedVersion: t.version,
        accountId: c.accountId || undefined,
        fromAccountId: c.fromAccountId || undefined,
        toAccountId: c.toAccountId || undefined,
        amountMinor: String(c.amount),
        occurredOn: c.date,
        note: c.note,
      }).then((r) => transaction(r.transaction)),
    createRefund: (r: { key: string; of: string; accountId?: string; amount: number; date: string; note: string; splits: Split[] }) =>
      send("POST", "/refunds", {
        idempotencyKey: r.key,
        refundOfTransactionId: r.of,
        accountId: r.accountId || undefined,
        amountMinor: String(r.amount),
        occurredOn: r.date,
        note: r.note,
        splits: r.splits.map((s) => ({ categoryId: s.categoryId, amountMinor: String(s.amount) })),
      }).then((x) => transaction(x.transaction)),
    createTransfer: (t: { key: string; from: string; to: string; amount: number; date: string; note: string; paidBy?: string; fee: number; feeAccountId?: string; feeCategoryId?: string; savingsUse?: SavingsUseInput }) =>
      send("POST", "/transfers", {
        savingsUse: savingsUseBody(t.savingsUse),
        idempotencyKey: t.key,
        fromAccountId: t.from,
        toAccountId: t.to,
        amountMinor: String(t.amount),
        occurredOn: t.date,
        note: t.note,
        paidBy: t.paidBy || undefined,
        fee: t.fee > 0 ? { amountMinor: String(t.fee), accountId: t.feeAccountId || undefined, splits: t.feeCategoryId ? [{ categoryId: t.feeCategoryId, amountMinor: String(t.fee) }] : [] } : undefined,
      }).then((r) => transaction(r.transaction)),
    deleteTransfer: (id: string) => send("DELETE", `/transfers/${enc(id)}`),
    undoTransfer: (id: string) => send("POST", `/transfers/${enc(id)}/undo`),

    budgets: (month: string) =>
      get(`/budgets${q({ month })}`).then((r) => ({
        workspace: budgetLine(r.workspace),
        categories: (r.categories ?? []).map(budgetLine) as BudgetLine[],
        allocated: num(r.allocatedMinor),
        unallocated: num(r.unallocatedMinor),
        currency: (r.currency ?? "VND") as string,
        otherSpent: money(r.otherCurrenciesSpent),
      })),
    budgetHistory: (categoryId?: string) =>
      get(`/budgets/history${q({ categoryId })}`).then((r) => ((r.rules ?? []) as Raw[]).map((x) => ({ id: x.id as string, amount: num(x.amountMinor), from: (x.effectiveFrom ?? "") as string, to: (x.effectiveTo ?? "") as string }))),
    setWorkspaceBudget: (amount: number, from: string) => send("PUT", "/budgets/workspace", { amountMinor: String(amount), effectiveFrom: from }),
    setCategoryBudget: (categoryId: string, amount: number, from: string) => send("PUT", `/budgets/categories/${enc(categoryId)}`, { amountMinor: String(amount), effectiveFrom: from }),
    clearBudget: (categoryId: string | undefined, from: string) => send("POST", "/budgets/clear", { categoryId: categoryId || undefined, effectiveFrom: from }),

    /** `status` narrows the list (the service lists every one but the voided when it is empty). */
    debts: (kind: DebtKind | "", token: string, status?: "open" | "overdue" | "settled") =>
      get(`/debts${q({ kind: kind ? `DEBT_KIND_${kind.toUpperCase()}` : undefined, status: status ? `DEBT_STATUS_${status.toUpperCase()}` : undefined, pageToken: token, pageSize: 30 })}`).then((r) => ({
        items: (r.debts ?? []).map(debt) as Debt[],
        next: (r.nextPageToken ?? "") as string,
        receivables: money(r.receivables),
        payables: money(r.payables),
      })),
    debt: (id: string) => get(`/debts/${enc(id)}`).then((r) => debt(r.debt)),
    createDebt: (d: {
      key: string;
      kind: DebtKind;
      counterparty: string;
      amount: number;
      accountId: string;
      date: string;
      due: string;
      note: string;
      existing?: boolean;
      paidBefore?: number;
      schedule?: { dueOn: string; principal: number }[];
      loan?: LoanTerms;
      nextBusinessDay?: boolean;
    }) =>
      send("POST", "/debts", {
        idempotencyKey: d.key,
        kind: `DEBT_KIND_${d.kind.toUpperCase()}`,
        counterparty: d.counterparty,
        principalMinor: String(d.amount),
        accountId: d.accountId,
        openedOn: d.date,
        dueOn: d.due || undefined,
        note: d.note,
        existing: d.existing || undefined,
        paidBeforeMinor: d.existing && d.paidBefore ? String(d.paidBefore) : undefined,
        schedule: !d.loan && d.existing && d.schedule?.length ? d.schedule.map((r) => ({ dueOn: r.dueOn, principalMinor: String(r.principal) })) : undefined,
        loan: d.loan ? loanBody(d.loan) : undefined,
        nextBusinessDay: !d.loan && d.nextBusinessDay ? true : undefined,
      }).then((r) => debt(r.debt)),
    /** `payAccountId` empty clears the default account of a loan; absent leaves it. */
    updateDebt: (d: Debt, patch: { counterparty: string; due: string; note: string; nextBusinessDay?: boolean; payAccountId?: string }) =>
      send("PUT", `/debts/${enc(d.id)}`, { expectedVersion: d.version, counterparty: patch.counterparty, dueOn: patch.due || undefined, note: patch.note, nextBusinessDay: patch.nextBusinessDay, payAccountId: patch.payAccountId }).then((r) =>
        debt(r.debt),
      ),
    /** The schedule a loan would have; `principal` is the original one with `loan.fromContract`, else the amount that remains. */
    previewDebtSchedule: (p: { principal: number; currency: string; loan: LoanTerms; openedOn?: string }) =>
      send("POST", "/debts/preview-schedule", { principalMinor: String(p.principal), currency: p.currency, loan: loanBody(p.loan), openedOn: p.openedOn || undefined }).then((r) => ({
        periods: ((r.periods ?? []) as Raw[]).map(debtPeriod),
        totals: scheduleTotals(r.totals),
        remaining: num(r.remainingMinor),
        calendarIncomplete: !!r.calendarIncomplete,
      })),
    convertDebtToLoan: (d: Debt, key: string, loan: LoanTerms) =>
      send("POST", `/debts/${enc(d.id)}/loan`, { expectedVersion: d.version, idempotencyKey: key, loan: loanBody(loan) }).then((r) => ({ debt: debt(r.debt), calendarIncomplete: !!r.calendarIncomplete })),
    removeDebtLoan: (d: Debt) => send("DELETE", `/debts/${enc(d.id)}/loan${q({ expectedVersion: d.version })}`).then((r) => debt(r.debt)),
    setDebtRate: (d: Debt, effectiveOn: string, rateBps: number) => send("POST", `/debts/${enc(d.id)}/rates`, { effectiveOn, rateBps, expectedVersion: d.version }).then((r) => debt(r.debt)),
    deleteDebtRate: (d: Debt, effectiveOn: string) => send("DELETE", `/debts/${enc(d.id)}/rates/${enc(effectiveOn)}${q({ expectedVersion: d.version })}`).then((r) => debt(r.debt)),
    voidDebt: (id: string) => send("POST", `/debts/${enc(id)}/void`),
    payments: (id: string) => get(`/debts/${enc(id)}/payments${q({ includeVoided: true })}`).then((r) => (r.payments ?? []).map(payment) as DebtPayment[]),
    recordPayment: (id: string, p: { key: string; accountId: string; date: string; principal: number; interest: number; fee: number; note: string; savingsUse?: SavingsUseInput; scheduleSeq?: number; prepayEffect?: PrepayEffect }) =>
      send("POST", `/debts/${enc(id)}/payments`, {
        scheduleSeq: p.scheduleSeq,
        prepayEffect: p.prepayEffect ? `PREPAY_EFFECT_${p.prepayEffect.toUpperCase()}` : undefined,
        savingsUse: savingsUseBody(p.savingsUse),
        idempotencyKey: p.key,
        accountId: p.accountId,
        paidOn: p.date,
        principalMinor: String(p.principal),
        interestMinor: String(p.interest),
        feeMinor: String(p.fee),
        note: p.note,
      }).then((r) => ({ payment: payment(r.payment), debt: debt(r.debt) })),
    voidPayment: (id: string) => send("POST", `/debt-payments/${enc(id)}/void`),
    adjustDebt: (id: string, key: string, delta: number, reason: string) => send("POST", `/debts/${enc(id)}/adjust`, { idempotencyKey: key, deltaMinor: String(delta), reason }).then((r) => debt(r.debt)),

    /** `accountId`: the plans of one card, with what the card owes split into installments and the rest. */
    installmentPlans: (f: { accountId?: string; status?: PlanStatus }): Promise<InstallmentOverview> =>
      get(`/installments${q({ accountId: f.accountId, status: f.status ? `INSTALLMENT_PLAN_STATUS_${f.status.toUpperCase()}` : undefined, pageSize: 100 })}`).then((r) => ({
        plans: ((r.plans ?? []) as Raw[]).map(installmentPlan),
        installmentOwed: num(r.installmentOwedMinor),
        regularOwed: num(r.regularOwedMinor),
        totalOwed: num(r.totalOwedMinor),
        creditLimit: num(r.creditLimitMinor),
        available: num(r.availableMinor),
        futureCommitted: num(r.futureCommittedMinor),
      })),
    installmentPlan: (id: string) => get(`/installments/${enc(id)}`).then((r) => installmentPlan(r.plan)),
    createInstallmentPlan: (p: NewInstallmentPlan) =>
      send("POST", "/installments", {
        idempotencyKey: p.key,
        accountId: p.accountId,
        planType: `INSTALLMENT_PLAN_TYPE_${p.planType.toUpperCase()}`,
        collectionMethod: p.planType === "merchant" && p.collection ? `INSTALLMENT_COLLECTION_METHOD_${p.collection.toUpperCase()}` : undefined,
        chargeAccountId: p.collection === "monthly_charges" ? p.chargeAccountId || undefined : undefined,
        name: p.name,
        principalMinor: String(p.principal),
        interestTotalMinor: String(p.interestTotal ?? 0),
        feeMinor: String(p.fee ?? 0),
        feeKind: `INSTALLMENT_FEE_KIND_${p.planType === "merchant" ? "MERCHANT" : "CONVERSION"}`,
        feeTreatment: p.fee ? `INSTALLMENT_FEE_TREATMENT_${(p.feeTreatment ?? "charged_to_card").toUpperCase()}` : undefined,
        feeAccountId: p.feeAccountId || undefined,
        installmentCount: p.count,
        firstDueOn: p.firstDueOn,
        nextBusinessDay: p.nextBusinessDay || undefined,
        originalTransactionId: p.originalTransactionId || undefined,
        createPurchase: p.createPurchase ? { categoryId: p.createPurchase.categoryId, occurredOn: p.createPurchase.date } : undefined,
        imported: p.imported || undefined,
        paidCount: p.imported ? (p.paidCount ?? 0) : undefined,
        remainingPrincipalMinor: p.imported && p.remainingPrincipal ? String(p.remainingPrincipal) : undefined,
        note: p.note || undefined,
      }).then((r) => installmentPlan(r.plan)),
    updateInstallmentPlan: (p: InstallmentPlan, patch: { name: string; note: string; nextBusinessDay?: boolean }) =>
      send("PUT", `/installments/${enc(p.id)}`, { expectedVersion: p.version, name: patch.name, note: patch.note, nextBusinessDay: patch.nextBusinessDay }).then((r) => ({ ...installmentPlan(r.plan), calendarIncomplete: !!r.calendarIncomplete })),
    cancelInstallmentPlan: (id: string) => send("POST", `/installments/${enc(id)}/cancel`),
    markInstallmentCharged: (periodId: string, chargedOn?: string) => send("POST", `/installment-periods/${enc(periodId)}/charged`, { chargedOn: chargedOn || undefined }),
    recordInstallmentCharge: (periodId: string, c: { key: string; chargedOn: string; amount: number; categoryId: string; accountId: string; note?: string }) =>
      send("POST", `/installment-periods/${enc(periodId)}/charge`, { idempotencyKey: c.key, chargedOn: c.chargedOn, amountMinor: String(c.amount), categoryId: c.categoryId, accountId: c.accountId, note: c.note || undefined }),
    undoInstallmentCharge: (periodId: string) => send("POST", `/installment-periods/${enc(periodId)}/charge/undo`),
    /** Pays periods with a new transfer (`create`) or one that exists; `allocations` is what each period gets of it. */
    recordInstallmentPayment: (planId: string, p: { key: string; create?: { fromAccountId: string; amount: number; paidOn: string; note: string }; existingTransactionId?: string; allocations: { periodId: string; amount: number }[] }) =>
      send("POST", `/installments/${enc(planId)}/payments`, {
        idempotencyKey: p.key,
        create: p.create ? { fromAccountId: p.create.fromAccountId, transferAmountMinor: String(p.create.amount), paidOn: p.create.paidOn, note: p.create.note } : undefined,
        existingTransactionId: p.existingTransactionId || undefined,
        allocations: p.allocations.map((a) => ({ periodId: a.periodId, amountMinor: String(a.amount) })),
      }).then((r) => ({ plan: installmentPlan(r.plan), unallocated: num(r.unallocatedMinor) })),
    undoInstallmentPayment: (allocationId: string) => send("POST", `/installment-payments/${enc(allocationId)}/undo`),
    waiveInstallment: (periodId: string) => send("POST", `/installment-periods/${enc(periodId)}/waive`),
    linkableTransfers: (planId: string) => get(`/installments/${enc(planId)}/linkable-transfers`).then((r) => ((r.transfers ?? []) as Raw[]).map(linkable)),
    previewInstallmentSettlement: (planId: string, settledOn: string): Promise<SettlementPreview> =>
      get(`/installments/${enc(planId)}/settlement-preview${q({ settledOn })}`).then((r) => ({
        remainingPrincipal: num(r.remainingPrincipalMinor),
        remainingFutureInterest: num(r.remainingFutureInterestMinor),
        openPeriodCount: num(r.openPeriodCount),
        chargedUnpaid: num(r.chargedUnpaidMinor),
      })),
    settleInstallmentPlan: (planId: string, s: InstallmentSettle) =>
      send("POST", `/installments/${enc(planId)}/settle`, {
        idempotencyKey: s.key,
        settledOn: s.settledOn,
        principalSettledMinor: String(s.principalSettled),
        interestBilledMinor: String(s.interestBilled),
        interestWaivedMinor: String(s.interestWaived),
        settlementFeeMinor: String(s.fee),
        settlementFeeTreatment: `INSTALLMENT_FEE_TREATMENT_${s.feeTreatment.toUpperCase()}`,
        actualSettlementMinor: String(s.actual),
        create: s.create ? { fundingAccountId: s.create.fundingAccountId, paidOn: s.create.paidOn } : undefined,
        existingTransactionId: s.existingTransactionId || undefined,
      }).then((r) => ({ plan: installmentPlan(r.plan), settlement: settlement(r.settlement ?? {}) })),
    undoInstallmentSettlement: (planId: string) => send("POST", `/installments/${enc(planId)}/settle/undo`),

    savingsGoals: (includeArchived = false) => get(`/savings/goals${q({ includeArchived })}`).then((r) => ({ goals: ((r.goals ?? []) as Raw[]).map(savingsGoal), allocated: money(r.allocated), today: (r.today ?? "") as string })),
    /** One group of the goals: the active ones whole, the used or the archived ones a page at a time (the last used / archived first). The counts are those of every goal. */
    savingsGoalsGroup: (f: { group: "active" | "used" | "archived"; hideEmpty?: boolean }, token: string) =>
      get(`/savings/goals${q({ group: `SAVINGS_GROUP_${f.group.toUpperCase()}`, hideEmpty: f.hideEmpty, pageToken: token, pageSize: 12 })}`).then((r) => ({
        items: ((r.goals ?? []) as Raw[]).map(savingsGoal),
        next: (r.nextPageToken ?? "") as string,
        allocated: money(r.allocated),
        today: (r.today ?? "") as string,
        usedCount: num(r.usedCount),
        usedEmptyCount: num(r.usedEmptyCount),
        archivedCount: num(r.archivedCount),
      })),
    savingsGoal: (id: string) => get(`/savings/goals/${enc(id)}`).then((r) => savingsGoal(r.goal)),
    createSavingsGoal: (g: {
      key: string;
      name: string;
      note: string;
      currency?: string;
      target: number;
      startDate?: string;
      targetDate: string;
      monthly: number;
      reminderDay: number;
      visibility: Visibility;
      grants?: { userId: string; level: "view" | "write" }[];
    }) =>
      send("POST", "/savings/goals", {
        idempotencyKey: g.key,
        name: g.name,
        note: g.note,
        currency: g.currency || undefined,
        targetMinor: String(g.target),
        startDate: g.startDate || undefined,
        targetDate: g.targetDate || undefined,
        monthlyMinor: g.monthly ? String(g.monthly) : undefined,
        reminderDay: g.reminderDay || undefined,
        visibility: `ACCOUNT_VISIBILITY_${g.visibility.toUpperCase()}`,
        grants: g.visibility === "restricted" ? (g.grants ?? []).map((x) => ({ userId: x.userId, level: accessLevel(x.level) })) : undefined,
      }).then((r) => savingsGoal(r.goal)),
    updateSavingsGoal: (g: SavingsGoal, p: { name: string; note: string; target: number; targetDate: string; monthly: number; reminderDay: number }) =>
      send("PUT", `/savings/goals/${enc(g.id)}`, {
        expectedVersion: g.version,
        name: p.name,
        note: p.note,
        targetMinor: String(p.target),
        targetDate: p.targetDate,
        monthlyMinor: String(p.monthly),
        reminderDay: p.reminderDay,
      }).then((r) => savingsGoal(r.goal)),
    setSavingsAccess: (g: SavingsGoal, visibility: Visibility, grants: { userId: string; level: "view" | "write" }[]) =>
      send("PUT", `/savings/goals/${enc(g.id)}/access`, {
        expectedVersion: g.version,
        visibility: `ACCOUNT_VISIBILITY_${visibility.toUpperCase()}`,
        grants: grants.map((x) => ({ userId: x.userId, level: accessLevel(x.level) })),
      }).then((r) => savingsGoal(r.goal)),
    archiveSavingsGoal: (id: string) => send("POST", `/savings/goals/${enc(id)}/archive`),
    restoreSavingsGoal: (id: string) => send("POST", `/savings/goals/${enc(id)}/restore`),
    /** Sets money of an account aside for the goal: no money moves and nothing is posted to the ledger. */
    contributeSavings: (goalId: string, c: { key: string; accountId: string; amount: number; date: string; note: string }) =>
      send("POST", `/savings/goals/${enc(goalId)}/contributions`, { idempotencyKey: c.key, accountId: c.accountId, amountMinor: String(c.amount), occurredOn: c.date, note: c.note }).then((r) => ({
        goal: savingsGoal(r.goal),
        entry: savingsEntry(r.entry),
      })),
    withdrawSavings: (goalId: string, c: { key: string; accountId: string; amount: number; date: string; note: string }) =>
      send("POST", `/savings/goals/${enc(goalId)}/withdrawals`, { idempotencyKey: c.key, accountId: c.accountId, amountMinor: String(c.amount), occurredOn: c.date, note: c.note }).then((r) => ({
        goal: savingsGoal(r.goal),
        entry: savingsEntry(r.entry),
      })),
    /** Gives money of a goal to an expense, a transfer (transactionId) or a debt payment (debtPaymentId) that exists: nothing is posted to the ledger. */
    useSavings: (goalId: string, c: { key: string; transactionId?: string; debtPaymentId?: string; amount: number; markUsed?: boolean; releaseUnused?: boolean }) =>
      send("POST", `/savings/goals/${enc(goalId)}/uses`, {
        idempotencyKey: c.key,
        transactionId: c.transactionId || undefined,
        debtPaymentId: c.debtPaymentId || undefined,
        amountMinor: String(c.amount),
        markUsed: !!c.markUsed,
        releaseUnused: !!c.releaseUnused,
      }).then((r) => ({ goal: savingsGoal(r.goal), entry: savingsEntry(r.entry) })),
    /** Confirms the goal did its job; releaseUnused gives back what it still holds. */
    markSavingsGoalUsed: (goalId: string, c: { key: string; releaseUnused: boolean }) => send("POST", `/savings/goals/${enc(goalId)}/mark-used`, { idempotencyKey: c.key, releaseUnused: c.releaseUnused }).then((r) => savingsGoal(r.goal)),
    reopenSavingsGoal: (id: string) => send("POST", `/savings/goals/${enc(id)}/reopen`),
    savingsEntries: (f: { goalId?: string; accountId?: string }, token: string) =>
      get(`/savings/entries${q({ goalId: f.goalId, accountId: f.accountId, pageToken: token, pageSize: 30 })}`).then((r) => ({ items: ((r.entries ?? []) as Raw[]).map(savingsEntry), next: (r.nextPageToken ?? "") as string })),
    savingsReport: (month: string, months: number): Promise<SavingsReport> =>
      get(`/savings/report${q({ month, months })}`).then((r) => {
        const p = (r.report ?? {}) as Raw;
        return {
          currency: (p.currency ?? "VND") as string,
          allocated: money(p.allocated),
          months: ((p.months ?? []) as Raw[]).map((m) => ({ month: m.month as string, contributed: num(m.contributedMinor), withdrawn: num(m.withdrawnMinor), net: num(m.netMinor), income: num(m.incomeMinor) })),
          active: num(p.goalsActive),
          onTrack: num(p.goalsOnTrack),
          behind: num(p.goalsBehind),
          overdue: num(p.goalsOverdue),
          completed: num(p.goalsCompleted),
          underfunded: num(p.goalsUnderfunded),
          recent: ((p.recent ?? []) as Raw[]).map(savingsEntry),
        };
      }),

    /** The codes of the countries the calendar service has days off for (not a call of the workspace). */
    calendarCountries: () => c.api<{ countries?: { country: string }[] }>("GET", "/api/calendar/countries").then((r) => (r.countries ?? []).map((x) => x.country)),

    // protojson leaves a false flag out: absent means off
    settings: () =>
      get("/settings").then((r): Settings => {
        const n = (r.settings?.notifications ?? {}) as Raw;
        return {
          currency: (r.settings?.currency ?? "VND") as string,
          timezone: (r.settings?.timezone ?? "Asia/Ho_Chi_Minh") as string,
          country: (r.settings?.country ?? "") as string,
          notifications: { budget: !!n.budget, debtDue: !!n.debtDue, accountAccess: !!n.accountAccess, memberActivity: !!n.memberActivity, plannedDue: !!n.plannedDue, savings: !!n.savings, installments: !!n.installments },
        };
      }),
    /** Only the notification switches are sent: the currency stays as it is. */
    updateNotifications: (n: NotificationSettings) => send("PUT", "/settings", { notifications: n }),
    updateTimezone: (timezone: string) => send("PUT", "/settings", { timezone }),
    updateCountry: (country: string) => send("PUT", "/settings", { country }),

    quickAdd: () =>
      get("/quick-add").then((r) => ({
        expense: (r.expenseCategories ?? []).map(category) as Category[],
        income: (r.incomeCategories ?? []).map(category) as Category[],
        accounts: (r.accounts ?? []).map((a: Raw) => ({ account: account(a.account), lastUsed: !!a.lastUsed })) as { account: Account; lastUsed: boolean }[],
        lastPayer: (r.lastPayer ?? "") as string,
        currency: (r.currency ?? "VND") as string,
      })),
    dashboard: (month: string) =>
      get(`/dashboard${q({ month })}`).then((r) => ({
        assets: money(r.assets),
        liabilities: money(r.liabilities),
        receivables: money(r.receivables),
        payables: money(r.payables),
        netWorth: money(r.netWorth),
        income: money(r.income),
        expense: money(r.expense),
        previousIncome: money(r.previousIncome),
        previousExpense: money(r.previousExpense),
        accounts: (r.accounts ?? []).map(account) as Account[],
        workspaceBudget: budgetLine(r.workspaceBudget),
        categoryBudgets: (r.categoryBudgets ?? []).map(budgetLine) as BudgetLine[],
        byCategory: ranked(r.expenseByCategory),
        byMember: ranked(r.expenseByMember),
        recent: (r.recent ?? []).map(transaction) as Transaction[],
        upcoming: (r.upcoming ?? []).map(transaction) as Transaction[],
        upcomingDebts: ((r.upcomingDebts ?? []) as Raw[]).map(debtDue),
        upcomingInstallments: ((r.upcomingInstallments ?? []) as Raw[]).map(installmentDue),
        upcomingCards: ((r.upcomingCards ?? []) as Raw[]).map(cardDue),
        today: (r.today ?? "") as string,
        privateAccounts: r.privateAccounts ? { assets: money(r.privateAccounts.assets), accounts: num(r.privateAccounts.accounts) } : undefined,
        overdueDebts: num(r.overdueDebts),
        overdueInstallments: num(r.overdueInstallments),
        currency: (r.currency ?? "VND") as string,
        savingsTotal: money(r.savingsTotal),
        underfundedGoals: num(r.underfundedGoals),
      })),
    report: (month: string, months: number, scope: "family" | "mine") =>
      get(`/report${q({ month, months, scope: scope === "mine" ? "REPORT_SCOPE_MINE" : "REPORT_SCOPE_FAMILY" })}`).then((r) => ({
        currency: (r.currency ?? "VND") as string,
        income: num(r.incomeMinor),
        expense: num(r.expenseMinor),
        net: num(r.netMinor),
        previousExpense: num(r.previousExpenseMinor),
        byCategory: ranked(r.expenseByCategory),
        incomeByCategory: ranked(r.incomeByCategory),
        byMember: ranked(r.expenseByMember),
        top: (r.topTransactions ?? []).map(transaction) as Transaction[],
        cashFlow: ((r.cashFlow ?? []) as Raw[]).map((p) => ({ month: p.month as string, income: num(p.incomeMinor), expense: num(p.expenseMinor), net: num(p.netMinor), adjustments: num(p.adjustmentsMinor) })),
        trends: ((r.trends ?? []) as Raw[]).map((t) => ({ categoryId: t.categoryId as string, monthly: ((t.monthlyMinor ?? []) as unknown[]).map(num) })),
        trendMonths: (r.trendMonths ?? []) as string[],
        other: money(r.otherCurrencies),
      })),
  };
}

export type FinanceApi = ReturnType<typeof financeApi>;

/** The calls bound to the signed in client and a workspace; stable between renders so it can be a dependency. */
export function useFinance(workspaceId: string): FinanceApi {
  const { client } = useAuth();
  return useMemo(() => financeApi(client, workspaceId), [client, workspaceId]);
}
