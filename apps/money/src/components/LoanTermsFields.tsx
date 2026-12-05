import { Button, DatePicker, ErrorAlert, Loading, MoneyField, SelectField, StatGrid, StatCard, SwitchRow, TextField } from "@huponx/ui-kit";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import { LOAN_METHODS } from "../finance";
import type { LoanMethod, LoanTerms, PrepayEffect, ScheduleTotals, DebtPeriod } from "../finance";
import { SchedulePeriods } from "./DebtSchedule";
import { addMonths } from "./InstallmentParts";

/** "new": a loan made now; "contract": one that existed before the app, by its contract; "remaining": only the balance and the periods left are known. */
export type LoanMode = "new" | "contract" | "remaining";

export interface LoanDraft {
  method: LoanMethod;
  /** Yearly rate in percent, as typed. */
  ratePct: string;
  /** The number of periods; the periods left in the "remaining" mode. */
  term: string;
  firstDue: string;
  grace: string;
  fee: number | null;
  prepayFeePct: string;
  nextBusinessDay: boolean;
  byDays: boolean;
  payAccountId: string;
  prepayMode: PrepayEffect;
  steps: { k: number; effectiveOn: string; ratePct: string }[];
  /** Existing loans only. */
  mode: "contract" | "remaining";
  /** Periods already paid, as typed (contract: of the contract; remaining: done before the periods left). */
  paid: string;
  /** The balance the bank reports (contract mode); null = the one of the preview. */
  remaining: number | null;
}

export const emptyLoanDraft = (firstDue: string, payAccountId = ""): LoanDraft => ({
  method: "equal_principal",
  ratePct: "",
  term: "",
  firstDue,
  grace: "",
  fee: null,
  prepayFeePct: "",
  nextBusinessDay: false,
  byDays: false,
  payAccountId,
  prepayMode: "recompute",
  steps: [],
  mode: "contract",
  paid: "",
  remaining: null,
});

const NONE = "none";
const dec = (s: string): number | null => {
  const n = Number(s.trim().replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};
const int = (s: string): number => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : 0);
/** A yearly rate in percent to basis points. */
export const pctToBps = (pct: string): number | null => {
  const n = dec(pct);
  return n === null ? null : Math.round(n * 100);
};
/** Basis points as a percent ("10.5"). */
export const bpsToPct = (bps: number): string => String(bps / 100);

/** The mode a loan form is in: a conversion only knows what remains; an existing loan is by its contract or by what remains. */
export const loanModeOf = (d: LoanDraft, existing: boolean, convert = false): LoanMode => (convert ? "remaining" : existing ? d.mode : "new");

/** Whether the days between the day the money was lent and a month before the first due date can differ from a whole month. */
export const showByDays = (mode: LoanMode, openedOn: string | undefined, firstDue: string): boolean => mode !== "remaining" && !!openedOn && !!firstDue && openedOn !== addMonths(firstDue, -1);

/** The terms of the form, or null while a required field is missing or wrong. */
export function loanTermsOf(d: LoanDraft, mode: LoanMode, openedOn?: string): LoanTerms | null {
  const rate = pctToBps(d.ratePct);
  const left = int(d.term);
  const paid = mode === "new" ? 0 : int(d.paid);
  const termMonths = mode === "remaining" ? paid + left : left;
  const prepayFeeBps = d.prepayFeePct.trim() === "" ? 0 : pctToBps(d.prepayFeePct);
  if (rate === null || prepayFeeBps === null || left < 1 || termMonths > 360 || !d.firstDue || (mode === "contract" && paid >= termMonths)) return null;
  const steps = d.steps.filter((s) => s.effectiveOn && pctToBps(s.ratePct) !== null).map((s) => ({ effectiveOn: s.effectiveOn, rateBps: pctToBps(s.ratePct) ?? 0 }));
  return {
    method: d.method,
    rateBps: rate,
    termMonths,
    firstDueOn: d.firstDue,
    graceMonths: int(d.grace),
    periodFee: d.fee ?? 0,
    prepayFeeBps,
    nextBusinessDay: d.nextBusinessDay,
    paidPeriods: paid,
    prepayMode: d.method === "flat" ? "recompute" : d.prepayMode,
    prorateFirstPeriod: d.byDays && showByDays(mode, openedOn, d.firstDue),
    payAccountId: d.payAccountId,
    rateSteps: steps,
    openingRemaining: mode === "contract" && d.remaining !== null ? d.remaining : undefined,
    fromContract: mode === "contract",
  };
}

export interface LoanPreview {
  loading: boolean;
  error?: unknown;
  data?: { periods: DebtPeriod[]; totals: ScheduleTotals; remaining: number; calendarIncomplete: boolean };
}

/** The schedule of the terms, asked from the service a moment after the last change. */
export function useLoanPreview(a: { principal: number | null; currency: string; loan: LoanTerms | null; openedOn?: string; original?: number | null }): LoanPreview {
  const { api } = useFinanceContext();
  const [state, setState] = useState<LoanPreview>({ loading: false });
  // only the preview: a balance with periods already paid and a known original principal is scheduled as the contract the server saves
  const asked =
    a.loan && a.principal && !a.loan.fromContract && a.loan.paidPeriods > 0 && a.original && a.original > a.principal
      ? { principal: a.original, loan: { ...a.loan, fromContract: true, firstDueOn: addMonths(a.loan.firstDueOn, -a.loan.paidPeriods), openingRemaining: a.principal } }
      : a;
  const sig = asked.loan && asked.principal ? JSON.stringify([asked.principal, a.currency, asked.loan, a.openedOn]) : "";
  useEffect(() => {
    if (!sig) {
      setState({ loading: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    const [principal, currency, loan, openedOn] = JSON.parse(sig) as [number, string, LoanTerms, string | undefined];
    const h = setTimeout(() => {
      api.previewDebtSchedule({ principal, currency, loan, openedOn }).then(
        (data) => live && setState({ loading: false, data }),
        (error: unknown) => live && setState({ loading: false, error }),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [api, sig]);
  return state;
}

/** The terms of a loan paid monthly, and the schedule they give. Used to create a debt and to turn one into a loan. */
export function LoanTermsFields({
  draft,
  onChange,
  mode,
  currency,
  openedOn,
  preview,
}: {
  draft: LoanDraft;
  onChange: (d: LoanDraft) => void;
  mode: LoanMode;
  currency: string;
  /** The day the money was lent. */
  openedOn?: string;
  preview: LoanPreview;
}) {
  const { t, i18n } = useTranslation();
  const { accounts, money, moneyCompact } = useFinanceContext();
  const lang = i18n.resolvedLanguage;
  const set = (patch: Partial<LoanDraft>) => onChange({ ...draft, ...patch });
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === currency);
  const days = showByDays(mode, openedOn, draft.firstDue);
  const data = preview.data;
  return (
    <div className="flex flex-col gap-4" data-testid="loan-fields">
      <SelectField label={t("debts.loan.method")} value={draft.method} onValueChange={(v) => set({ method: v as LoanMethod })} options={LOAN_METHODS.map((m) => ({ value: m, label: t(`debts.loan.methods.${m}`) }))} />
      <TextField label={t("debts.loan.rate")} inputMode="decimal" value={draft.ratePct} onChange={(e) => set({ ratePct: e.target.value })} />
      <TextField label={mode === "remaining" ? t("debts.loan.termLeft") : t("debts.loan.term")} type="number" min={1} max={360} value={draft.term} onChange={(e) => set({ term: e.target.value })} />
      {mode !== "new" ? (
        <TextField
          label={mode === "contract" ? t("debts.loan.paidPeriods") : t("debts.loan.doneOptional")}
          type="number"
          min={0}
          value={draft.paid}
          onChange={(e) => set({ paid: e.target.value })}
          hint={mode === "remaining" ? t("debts.loan.doneHint") : undefined}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{mode === "contract" ? t("debts.loan.contractFirstDue") : mode === "remaining" ? t("debts.loan.nextDue") : t("debts.loan.firstDue")}</span>
        <DatePicker value={draft.firstDue} onChange={(v) => set({ firstDue: v || draft.firstDue })} locale={lang} clearable={false} aria-label={t("debts.loan.firstDue")} />
      </div>
      {mode === "contract" ? (
        <MoneyField label={t("debts.loan.remainingBank")} value={draft.remaining} onValueChange={(v) => set({ remaining: v })} currency={currency} shorthand locale={lang} placeholder={data ? money(data.remaining, currency) : undefined} />
      ) : null}
      <TextField label={t("debts.loan.grace")} type="number" min={0} value={draft.grace} onChange={(e) => set({ grace: e.target.value })} />
      <MoneyField label={t("debts.loan.periodFee")} value={draft.fee} onValueChange={(v) => set({ fee: v })} currency={currency} shorthand locale={lang} />
      <TextField label={t("debts.loan.prepayFee")} inputMode="decimal" value={draft.prepayFeePct} onChange={(e) => set({ prepayFeePct: e.target.value })} />
      <SwitchRow label={t("debts.loan.nextBusinessDay")} hint={t("installments.nextBusinessDayHint")} checked={draft.nextBusinessDay} onChange={(v) => set({ nextBusinessDay: v })} />
      {days ? <SwitchRow label={t("debts.loan.byDays")} hint={t("debts.loan.byDaysHint")} checked={draft.byDays} onChange={(v) => set({ byDays: v })} /> : null}
      <SelectField
        label={t("debts.loan.payAccount")}
        value={draft.payAccountId || NONE}
        onValueChange={(v) => set({ payAccountId: v === NONE ? "" : v })}
        options={[{ value: NONE, label: t("debts.loan.noPayAccount") }, ...usable.map((a) => ({ value: a.id, label: a.name }))]}
      />
      {draft.method !== "flat" ? (
        <SelectField
          label={t("debts.loan.prepayMode")}
          value={draft.prepayMode}
          onValueChange={(v) => set({ prepayMode: v as PrepayEffect })}
          options={[
            { value: "recompute", label: t("debts.loan.prepayRecompute") },
            { value: "offset", label: t("debts.loan.prepayOffset") },
          ]}
        />
      ) : null}
      <div className="flex flex-col gap-2" data-testid="loan-rate-steps">
        <span className="text-sm font-medium">{t("debts.loan.rateSteps")}</span>
        {draft.steps.map((s) => (
          <div key={s.k} className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-xs text-muted-foreground">{t("debts.loan.effectiveOn")}</span>
              <DatePicker value={s.effectiveOn} onChange={(v) => set({ steps: draft.steps.map((x) => (x.k === s.k ? { ...x, effectiveOn: v } : x)) })} locale={lang} clearable={false} aria-label={t("debts.loan.effectiveOn")} />
            </div>
            <div className="min-w-0 flex-1">
              <TextField label={t("debts.loan.newRate")} inputMode="decimal" value={s.ratePct} onChange={(e) => set({ steps: draft.steps.map((x) => (x.k === s.k ? { ...x, ratePct: e.target.value } : x)) })} />
            </div>
            <Button type="button" variant="ghost" size="sm" title={t("debts.loan.removeRate")} onClick={() => set({ steps: draft.steps.filter((x) => x.k !== s.k) })}>
              <Trash2 aria-hidden="true" />
              <span className="sr-only">{t("debts.loan.removeRate")}</span>
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => set({ steps: [...draft.steps, { k: draft.steps.reduce((m, x) => Math.max(m, x.k), 0) + 1, effectiveOn: draft.firstDue, ratePct: draft.ratePct }] })}>
          <Plus aria-hidden="true" />
          {t("debts.loan.addRate")}
        </Button>
      </div>
      <div className="flex flex-col gap-3" data-testid="loan-preview">
        <h3 className="text-sm font-semibold">{t("debts.schedule.preview")}</h3>
        <ErrorAlert error={preview.error} />
        {preview.loading && !data ? <Loading /> : null}
        {data ? (
          <>
            {data.calendarIncomplete ? <p className="text-xs text-muted-foreground">{t("debts.schedule.calendarIncomplete")}</p> : null}
            <StatGrid columns={2}>
              {[
                [t("debts.schedule.firstAmount"), data.periods.find((p) => !p.historical)?.amountDue ?? 0],
                [t("debts.schedule.lastAmount"), data.periods[data.periods.length - 1]?.amountDue ?? 0],
                [t("debts.schedule.totalInterest"), data.totals.interest],
                [t("debts.schedule.totalFee"), data.totals.fee],
                [t("debts.schedule.totalPayable"), data.totals.total],
              ].map(([label, v]) => (
                <StatCard key={label as string} label={label as string} compact={moneyCompact(v as number, currency)}>
                  <span data-testid="preview-stat">{money(v as number, currency)}</span>
                </StatCard>
              ))}
            </StatGrid>
            <SchedulePeriods periods={data.periods} currency={currency} testId="loan-preview" />
          </>
        ) : null}
      </div>
    </div>
  );
}
