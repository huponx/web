import {
  ActionLabel,
  Actions,
  Badge,
  cn,
  ROW_ACTION,
  Button,
  DataTable,
  ErrorAlert,
  Loading,
  MoneyField,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  StatCard,
  StatGrid,
  TextField,
  tone,
  useAction,
  useConfirm,
  useLoad,
  formatDate,
  Amount,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DatePicker,
  SwitchRow,
} from "@huponx/ui-kit";
import { Ban, CalendarClock, Pencil, Percent, Repeat, Scale, Trash2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DebtPeriodBadges, SchedulePeriods } from "../components/DebtSchedule";
import { GoalUseField, goalUseInput, NO_GOAL, SavingsUseLines } from "../components/GoalUseField";
import type { GoalUseDraft } from "../components/GoalUseField";
import { addMonths } from "../components/InstallmentParts";
import { emptyLoanDraft, LoanTermsFields, loanTermsOf, pctToBps, bpsToPct, useLoanPreview } from "../components/LoanTermsFields";
import type { LoanDraft } from "../components/LoanTermsFields";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Debt, PrepayEffect } from "../finance";
import { statusVariant } from "./Debts";

type PayMode = "period" | "prepay" | "payoff";

/** `seq`: the period a payment is for (the one of `?pay=`); absent = the next one not done. */
function PaymentDialog({ debt, seq, onClose }: { debt: Debt; seq?: number; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload, money } = useFinanceContext();
  const act = useAction();
  const loan = debt.loan;
  const period = loan ? (seq ? debt.schedule.find((p) => p.seq === seq && p.status !== "done") : debt.nextPeriod) : undefined;
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === debt.currency);
  const [accountId, setAccountId] = useState(usable.find((a) => a.id === (loan?.payAccountId || debt.accountId))?.id ?? usable[0]?.id ?? "");
  const [mode, setMode] = useState<PayMode>("period");
  // a period is prefilled with what is left of it, the user can still type other amounts
  const [principal, setPrincipal] = useState<number | null>(period ? Math.max(0, period.principal - (period.status === "partially_paid" ? period.paidPrincipal : 0)) : null);
  const [interest, setInterest] = useState<number | null>(period ? period.interest : null);
  const [fee, setFee] = useState<number | null>(period ? period.fee : null);
  const [effect, setEffect] = useState<PrepayEffect>(loan?.prepayMode ?? "recompute");
  const [note, setNote] = useState("");
  // the goal whose money pays a debt I owe (optional); the money of a goal never pays what I am owed
  const [use, setUse] = useState<GoalUseDraft>(NO_GOAL);
  const [key] = useState(newKey);
  const total = (principal ?? 0) + (interest ?? 0) + (fee ?? 0);
  const over = (principal ?? 0) > debt.outstanding;
  const flat = loan?.method === "flat";
  function choose(m: PayMode) {
    setMode(m);
    if (m === "period") {
      setPrincipal(period ? period.principal : null);
      setInterest(period ? period.interest : null);
      setFee(period ? period.fee : null);
    } else if (m === "prepay") {
      setPrincipal(null);
      setInterest(null);
      setFee(null);
    } else if (debt.payoffQuote) {
      setPrincipal(debt.payoffQuote.principal);
      setInterest(debt.payoffQuote.accruedInterest);
      setFee(debt.payoffQuote.prepayFee);
    }
  }
  // the fee of a prepayment follows the amount; it stays editable
  function typePrepay(v: number | null) {
    setPrincipal(v);
    setFee(v && loan?.prepayFeeBps ? Math.round((v * loan.prepayFeeBps) / 10000) : null);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (total <= 0 || over || !accountId) return;
    if (
      await act.run(() =>
        api.recordPayment(debt.id, {
          key,
          accountId,
          date: new Date().toISOString().slice(0, 10),
          principal: principal ?? 0,
          interest: interest ?? 0,
          fee: fee ?? 0,
          note,
          savingsUse: debt.kind === "borrow" ? goalUseInput(use) : undefined,
          scheduleSeq: mode === "period" ? period?.seq : undefined,
          prepayEffect: mode === "prepay" && loan && !flat ? effect : undefined,
        }),
      )
    ) {
      reload();
      onClose();
    }
  }
  const lang = i18n.resolvedLanguage;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.pay")} description={debt.kind === "lend" ? t("debts.collectHint") : t("debts.repayHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {loan && mode === "period" && period ? (
          <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="pay-period">
            <span className="font-medium">{t("debts.loan.periodOf", { seq: period.seq, total: loan.termMonths })}</span>
            <span className="text-muted-foreground">{formatDate(period.dueOn, lang)}</span>
            <DebtPeriodBadges p={period} />
          </div>
        ) : null}
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
        {loan ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={mode === "period" ? "default" : "outline"} size="sm" onClick={() => choose("period")} disabled={!period}>
              {t("debts.loan.payPeriod")}
            </Button>
            <Button type="button" variant={mode === "prepay" ? "default" : "outline"} size="sm" onClick={() => choose("prepay")}>
              {t("debts.loan.prepay")}
            </Button>
            {debt.payoffQuote ? (
              <Button type="button" variant={mode === "payoff" ? "default" : "outline"} size="sm" onClick={() => choose("payoff")}>
                {t("debts.loan.payoff")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {mode === "payoff" && debt.payoffQuote ? (
          <p className="text-sm text-muted-foreground" data-testid="payoff-quote">
            {t("debts.loan.payoffHint", { date: formatDate(debt.payoffQuote.asOf, lang), amount: money(debt.payoffQuote.total, debt.currency) })}
          </p>
        ) : null}
        <MoneyField
          label={mode === "prepay" ? t("debts.loan.prepayAmount") : t("debts.principal")}
          value={principal}
          onValueChange={mode === "prepay" ? typePrepay : setPrincipal}
          currency={debt.currency}
          shorthand
          locale={lang}
          error={over ? t("debts.overpay", { amount: money(debt.outstanding, debt.currency) }) : undefined}
        />
        {!loan ? (
          <Button type="button" variant="outline" size="sm" className="self-end" onClick={() => setPrincipal(debt.outstanding)}>
            {t("debts.payAll")}
          </Button>
        ) : null}
        {mode === "prepay" && loan && !flat ? (
          <div className="flex flex-col gap-1">
            <SelectField
              label={t("debts.loan.prepayMode")}
              value={effect}
              onValueChange={(v) => setEffect(v as PrepayEffect)}
              options={[
                { value: "recompute", label: t("debts.loan.prepayRecompute") },
                { value: "offset", label: t("debts.loan.prepayOffset") },
              ]}
            />
            <p className="text-xs text-muted-foreground" data-testid="prepay-effect">
              {effect === "recompute" ? t("debts.loan.prepayRecomputeResult") : t("debts.loan.prepayOffsetResult", { amount: money(principal ?? 0, debt.currency) })}
            </p>
          </div>
        ) : null}
        <MoneyField label={mode === "payoff" ? t("debts.loan.accruedInterest") : t("debts.interest")} value={interest} onValueChange={setInterest} currency={debt.currency} shorthand locale={lang} />
        <MoneyField label={mode === "payoff" || mode === "prepay" ? t("debts.loan.prepayFeeLabel") : t("debts.fee")} value={fee} onValueChange={setFee} currency={debt.currency} shorthand locale={lang} />
        <GoalUseField accountId={accountId} currency={debt.currency} cost={total > 0 ? total : null} value={use} onChange={setUse} hidden={debt.kind !== "borrow"} />
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {loan ? <p className="text-xs text-muted-foreground">{t("debts.loan.recomputeNote")}</p> : null}
        <p role="status" className="text-sm font-medium">
          {t("debts.total", { amount: money(total, debt.currency) })}
        </p>
        <Actions>
          <Button type="submit" busy={act.busy} disabled={total <= 0 || over || !accountId}>
            {t("debts.pay")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** A debt without a loan becomes one paid monthly; what it has paid stays as history. */
function ConvertDialog({ debt, locked, onClose }: { debt: Debt; locked: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [remaining, setRemaining] = useState<number | null>(debt.outstanding);
  const [loan, setLoan] = useState<LoanDraft>(() => emptyLoanDraft(addMonths(new Date().toISOString().slice(0, 10), 1), debt.accountId));
  const [key] = useState(newKey);
  const terms = loanTermsOf(loan, "remaining", debt.openedOn);
  const preview = useLoanPreview({ principal: remaining, currency: debt.currency, loan: terms, openedOn: debt.openedOn, original: debt.principal + debt.paidBefore });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!terms || !remaining) return;
    // the balance travels with the terms only when the user changed it
    const body = remaining !== debt.outstanding ? { ...terms, openingRemaining: remaining } : terms;
    if (await act.run(() => api.convertDebtToLoan(debt, key, body))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.loan.convert")} description={t("debts.loan.convertHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField label={t("debts.remainingPrincipal")} value={remaining} onValueChange={setRemaining} currency={debt.currency} shorthand locale={i18n.resolvedLanguage} disabled={locked} />
        {locked ? <p className="text-xs text-muted-foreground">{t("debts.loan.remainingLocked")}</p> : null}
        <LoanTermsFields draft={loan} onChange={setLoan} mode="remaining" currency={debt.currency} openedOn={debt.openedOn} preview={preview} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!terms || !remaining}>
            {t("debts.loan.convert")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** A new yearly rate from a day on, with the next period it would give. */
function RateDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, money } = useFinanceContext();
  const act = useAction();
  const loan = debt.loan;
  const [on, setOn] = useState(new Date().toISOString().slice(0, 10));
  const [pct, setPct] = useState("");
  const bps = pctToBps(pct);
  const terms = useMemo(() => (loan && bps !== null && on ? { ...loan, rateSteps: [...loan.rateSteps.filter((s) => s.effectiveOn !== on), { effectiveOn: on, rateBps: bps }] } : null), [loan, bps, on]);
  const preview = useLoanPreview({ principal: loan?.fromContract ? debt.principal + debt.paidBefore : debt.principal, currency: debt.currency, loan: terms, openedOn: debt.openedOn });
  const next = preview.data?.periods.find((p) => p.seq === debt.nextPeriod?.seq);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (bps === null || !on) return;
    if (await act.run(() => api.setDebtRate(debt, on, bps))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.loan.changeRate")} description={t("debts.loan.changeRateHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("debts.loan.effectiveOn")}</span>
          <DatePicker value={on} onChange={(v) => setOn(v || on)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("debts.loan.effectiveOn")} />
        </div>
        <TextField label={t("debts.loan.newRate")} inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
        {next && debt.nextPeriod ? (
          <p className="text-sm text-muted-foreground" data-testid="rate-preview">
            {t("debts.loan.nextPeriodPreview", { seq: debt.nextPeriod.seq, amount: money(next.amountDue, debt.currency) })}
          </p>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={bps === null || !on}>
            {t("debts.loan.changeRate")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** The counterparty, the note and the due date of a debt; the working-day switch and, for a loan, the default account. */
function EditDebtDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload } = useFinanceContext();
  const act = useAction();
  const loan = debt.loan;
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === debt.currency);
  const [who, setWho] = useState(debt.counterparty);
  const [due, setDue] = useState(debt.dueOn);
  const [note, setNote] = useState(debt.note);
  const [nextBD, setNextBD] = useState(loan ? loan.nextBusinessDay : debt.nextBusinessDay);
  const [payAccountId, setPayAccountId] = useState(loan?.payAccountId ?? "");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!who.trim()) return;
    if (await act.run(() => api.updateDebt(debt, { counterparty: who.trim(), due: loan ? debt.dueOn : due, note, nextBusinessDay: nextBD, payAccountId: loan ? payAccountId : undefined }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.edit")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextField label={t("debts.counterparty")} value={who} onChange={(e) => setWho(e.target.value)} maxLength={100} required />
        {!loan ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("debts.due")}</span>
            <DatePicker value={due} onChange={setDue} locale={i18n.resolvedLanguage} clearable={true} aria-label={t("debts.due")} />
          </div>
        ) : null}
        <SwitchRow label={t("debts.loan.nextBusinessDay")} hint={t("installments.nextBusinessDayEditHint")} checked={nextBD} onChange={setNextBD} />
        {loan ? (
          <SelectField
            label={t("debts.loan.payAccount")}
            value={payAccountId || "none"}
            onValueChange={(v) => setPayAccountId(v === "none" ? "" : v)}
            options={[{ value: "none", label: t("debts.loan.noPayAccount") }, ...usable.map((a) => ({ value: a.id, label: a.name }))]}
          />
        ) : null}
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!who.trim()}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function AdjustDebtDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [raise, setRaise] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !reason.trim()) return;
    if (await act.run(() => api.adjustDebt(debt.id, key, raise ? amount : -amount, reason.trim()))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.adjust")} description={t("debts.adjustHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <div className="flex gap-2">
          <Button type="button" variant={raise ? "default" : "outline"} size="sm" onClick={() => setRaise(true)}>
            {t("debts.raise")}
          </Button>
          <Button type="button" variant={!raise ? "default" : "outline"} size="sm" onClick={() => setRaise(false)}>
            {t("debts.lower")}
          </Button>
        </div>
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={debt.currency} shorthand locale={i18n.resolvedLanguage} />
        <TextField label={t("accounts.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || !reason.trim()}>
            {t("debts.adjust")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** One debt: where it stands, its payments (principal + interest + fee), and what can be done with it. */
export function DebtDetail() {
  const { debtId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { api, tick, reload, workspace, canWrite, money } = useFinanceContext();
  const nav = useNavigate();
  const d = useLoad(() => api.debt(debtId), [api, debtId, tick]);
  const pays = useLoad(() => api.payments(debtId), [api, debtId, tick]);
  const [dialog, setDialog] = useState<"pay" | "adjust" | "convert" | "rate" | "edit">();
  // the periods already paid are hidden at first: a long loan has many
  const [showPaid, setShowPaid] = useState(false);
  const [paySeq, setPaySeq] = useState<number>();
  // ?pay=<seq> (from the dashboard) opens the payment of that period; an empty value, the payment of a debt without a loan
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const v = params.get("pay");
    if (v === null) return;
    setPaySeq(/^\d+$/.test(v) ? Number(v) : undefined);
    setDialog("pay");
    setParams({}, { replace: true });
  }, [params, setParams]);
  const act = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  if (d.loading) return <Loading />;
  if (!d.data) return <ErrorAlert error={d.error} />;
  const debt = d.data;
  const open = debt.status === "open" || debt.status === "overdue";
  const loan = debt.loan;
  const lang = i18n.resolvedLanguage;
  // the rate in force today: the last change from a day not after today, else the initial one
  const todayIso = new Date().toISOString().slice(0, 10);
  const rateNow = loan
    ? ([...loan.rateSteps]
        .filter((r) => r.effectiveOn <= todayIso)
        .sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn))
        .pop()?.rateBps ?? loan.rateBps)
    : 0;
  async function removeLoan() {
    if (!(await confirm({ message: t("debts.loan.removeConfirm") }))) return;
    if (await act.run(() => api.removeDebtLoan(debt))) reload();
  }
  async function deleteRate(on: string) {
    if (!(await confirm({ message: t("debts.loan.deleteRateConfirm") }))) return;
    if (await act.run(() => api.deleteDebtRate(debt, on))) reload();
  }
  async function voidDebt() {
    if (!(await confirm({ message: t("debts.voidConfirm") }))) return;
    if (await act.run(() => api.voidDebt(debt.id))) {
      reload();
      nav(`/w/${workspace.id}/debts?kind=${debt.kind}`);
    }
  }
  async function voidPay(id: string) {
    if (!(await confirm({ message: t("debts.voidPaymentConfirm") }))) return;
    if (await act.run(() => api.voidPayment(id))) reload();
  }
  return (
    <>
      {confirmDialog}
      {dialog === "pay" && open && canWrite ? <PaymentDialog debt={debt} seq={paySeq} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "convert" ? <ConvertDialog debt={debt} locked={(pays.data ?? []).some((p) => !p.voided)} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "rate" && loan ? <RateDialog debt={debt} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "edit" ? <EditDebtDialog debt={debt} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "adjust" ? <AdjustDebtDialog debt={debt} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={debt.kind === "lend" ? t("debts.receivable") : t("debts.payable")}
        actions={
          <>
            <div className="flex items-center gap-2">
              <Badge variant={statusVariant(debt.status)}>{t(`debts.status.${debt.status}`)}</Badge>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/w/${workspace.id}/debts?kind=${debt.kind}`}>{t("common.back")}</Link>
              </Button>
            </div>
          </>
        }
      >
        {debt.counterparty}
      </PageTitle>
      <ErrorAlert error={act.error} />
      <StatGrid>
        {[
          [t("debts.originalLabel"), debt.principal + debt.paidBefore],
          ...(debt.paidBefore > 0 ? [[debt.kind === "lend" ? t("debts.collectedBefore") : t("debts.paidBefore"), debt.paidBefore]] : []),
          [t("debts.principalPaid"), debt.principalPaid],
          [t("debts.outstandingLabel"), debt.outstanding],
          [debt.kind === "lend" ? t("debts.interestReceived") : t("debts.interestPaid"), debt.interest + debt.fee],
        ].map(([label, v]) => (
          <StatCard key={label as string} label={label as string}>
            <Amount minor={v as number} currency={debt.currency} />
          </StatCard>
        ))}
      </StatGrid>
      {canWrite && debt.status !== "voided" ? (
        <Actions>
          {open ? (
            <Button className={ROW_ACTION} title={t("debts.pay")} onClick={() => setDialog("pay")} data-testid="record-payment">
              <ActionLabel icon={Wallet}>{t("debts.pay")}</ActionLabel>
            </Button>
          ) : null}
          <Button variant="outline" className={ROW_ACTION} title={t("debts.edit")} onClick={() => setDialog("edit")}>
            <ActionLabel icon={Pencil}>{t("debts.edit")}</ActionLabel>
          </Button>
          {open && !loan ? (
            <Button variant="outline" className={ROW_ACTION} title={t("debts.loan.convert")} onClick={() => setDialog("convert")} data-testid="convert-loan">
              <ActionLabel icon={Repeat}>{t("debts.loan.convert")}</ActionLabel>
            </Button>
          ) : null}
          {loan ? (
            <Button variant="outline" className={ROW_ACTION} title={t("debts.loan.remove")} onClick={() => void removeLoan()}>
              <ActionLabel icon={CalendarClock}>{t("debts.loan.remove")}</ActionLabel>
            </Button>
          ) : null}
          <Button variant="outline" className={ROW_ACTION} title={t("debts.adjust")} onClick={() => setDialog("adjust")}>
            <ActionLabel icon={Scale}>{t("debts.adjust")}</ActionLabel>
          </Button>
          <Button variant="ghost" className={cn(tone.danger, ROW_ACTION)} title={t("debts.void")} onClick={() => void voidDebt()}>
            <ActionLabel icon={Ban}>{t("debts.void")}</ActionLabel>
          </Button>
        </Actions>
      ) : null}
      {loan ? (
        <>
          <Card data-testid="loan-rate">
            <CardHeader>
              <CardTitle>{t("debts.loan.rateCard")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">
                  {t(`debts.loan.methods.${loan.method}`)} · {t("debts.loan.currentRate")}
                </span>
                <span className="text-lg font-semibold tabular-nums" data-testid="current-rate">
                  {bpsToPct(rateNow)}%
                </span>
              </div>
              <ul className="flex flex-col gap-1 text-sm" data-testid="rate-history">
                <li className="flex items-center justify-between gap-2 text-muted-foreground">
                  <span>{t("debts.loan.initialRate")}</span>
                  <span className="tabular-nums">{bpsToPct(loan.rateBps)}%</span>
                </li>
                {[...loan.rateSteps]
                  .sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn))
                  .map((r) => (
                    <li key={r.effectiveOn} className="flex items-center justify-between gap-2">
                      <span>{formatDate(r.effectiveOn, lang)}</span>
                      <span className="flex items-center gap-1">
                        <span className="tabular-nums">{bpsToPct(r.rateBps)}%</span>
                        {canWrite && open ? (
                          <Button variant="ghost" size="sm" title={t("debts.loan.deleteRate")} onClick={() => void deleteRate(r.effectiveOn)}>
                            <Trash2 aria-hidden="true" />
                            <span className="sr-only">{t("debts.loan.deleteRate")}</span>
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  ))}
              </ul>
              {canWrite && open ? (
                <Button variant="outline" size="sm" className="self-start" onClick={() => setDialog("rate")}>
                  <Percent aria-hidden="true" />
                  {t("debts.loan.changeRate")}
                </Button>
              ) : null}
            </CardContent>
          </Card>
          <Card data-testid="loan-schedule">
            <CardHeader>
              <CardTitle>{t("debts.schedule.title")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {debt.schedule.some((p) => p.status === "done") ? (
                <SwitchRow
                  label={t("debts.schedule.showPaid")}
                  hint={t("debts.schedule.showPaidHint", { count: debt.schedule.filter((p) => p.status === "done").length })}
                  checked={showPaid}
                  onChange={setShowPaid}
                />
              ) : null}
              <SchedulePeriods periods={showPaid ? debt.schedule : debt.schedule.filter((p) => p.status !== "done")} currency={debt.currency} detail testId="debt-schedule" />
            </CardContent>
          </Card>
        </>
      ) : null}
      <h2 className="text-lg font-semibold">{t("debts.payments")}</h2>
      <ErrorAlert error={pays.error} />
      <DataTable
        empty={t("debts.noPayments")}
        rows={pays.data ?? []}
        rowKey={(p) => p.id}
        columns={[
          {
            header: t("form.date"),
            cell: (p) => (
              <div className={p.voided ? "line-through opacity-60" : undefined}>
                {formatDate(p.paidOn, i18n.resolvedLanguage)}
                {p.scheduleSeq ? <div className="text-xs text-muted-foreground">{t("debts.loan.periodN", { seq: p.scheduleSeq })}</div> : null}
                {/* a phone has no room for three more columns: the parts of the payment go under the date */}
                <div className="text-xs text-muted-foreground sm:hidden">
                  {[
                    [t("debts.principal"), p.principal],
                    [t("debts.interest"), p.interest],
                    [t("debts.fee"), p.fee],
                  ]
                    .filter(([, v]) => (v as number) > 0)
                    .map(([label, v]) => (
                      <div key={label as string}>{`${label as string} ${money(v as number, debt.currency)}`}</div>
                    ))}
                </div>
                <SavingsUseLines uses={p.savingsUses} currency={debt.currency} className="text-xs text-muted-foreground" />
              </div>
            ),
          },
          { header: t("debts.principal"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.principal, debt.currency) },
          { header: t("debts.interest"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.interest, debt.currency) },
          { header: t("debts.fee"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.fee, debt.currency) },
          { header: t("debts.totalLabel"), className: "text-right font-medium", cell: (p) => money(p.total, debt.currency) },
          {
            header: <span className="sr-only">{t("common.actions")}</span>,
            className: "text-right",
            cell: (p) =>
              canWrite && !p.voided ? (
                <Button variant="ghost" size="sm" className={cn(tone.danger, ROW_ACTION)} title={t("debts.voidPayment")} onClick={() => void voidPay(p.id)}>
                  <ActionLabel icon={Ban}>{t("debts.voidPayment")}</ActionLabel>
                </Button>
              ) : p.voided ? (
                <Badge>{t("transactions.voided")}</Badge>
              ) : null,
          },
        ]}
      />
    </>
  );
}
