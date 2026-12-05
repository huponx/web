import {
  ActionLabel,
  Actions,
  Amount,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
  DataTable,
  DatePicker,
  ErrorAlert,
  formatDate,
  Loading,
  MoneyField,
  PageTitle,
  Progress,
  ResponsiveDialog,
  ROW_ACTION,
  SelectField,
  StatCard,
  StatGrid,
  SwitchRow,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  tone,
  useAction,
  useConfirm,
  useLoad,
  useNarrow,
} from "@huponx/ui-kit";
import { Ban, CircleCheck, Flag, Plus, Receipt, Undo2, Wallet, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { isOpen, PeriodBadges } from "../components/InstallmentParts";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { InstallmentPeriod, InstallmentPlan } from "../finance";

interface AllocRow {
  k: number;
  periodId: string;
  amount: number | null;
}

/** Pays periods of the plan with a transfer: a new one, or one that exists; the part of it no period gets is an ordinary card repayment. */
function PaymentDialog({ plan, period, onClose }: { plan: InstallmentPlan; period: InstallmentPeriod; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, accountName, reload, today, money } = useFinanceContext();
  const act = useAction();
  const lang = i18n.resolvedLanguage;
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === plan.currency);
  const open = plan.periods.filter(isOpen);
  const [mode, setMode] = useState<"create" | "existing">("create");
  const [from, setFrom] = useState(usable[0]?.id ?? "");
  const [transfer, setTransfer] = useState<number | null>(null);
  const [paidOn, setPaidOn] = useState(today());
  const [note, setNote] = useState("");
  const [existingId, setExistingId] = useState("");
  const [rows, setRows] = useState<AllocRow[]>([{ k: 0, periodId: period.id, amount: period.remaining }]);
  const [next, setNext] = useState(1);
  const [key] = useState(newKey);
  const linkable = useLoad(() => (mode === "existing" ? api.linkableTransfers(plan.id) : Promise.resolve([])), [api, plan.id, mode]);
  const picked = (linkable.data ?? []).find((x) => x.transactionId === existingId);
  const allocated = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const total = mode === "existing" ? (picked?.unallocated ?? 0) : transfer || allocated;
  const regular = total - allocated;
  const remainingOf = (id: string) => plan.periods.find((x) => x.id === id)?.remaining ?? 0;
  const overRow = rows.some((r) => (r.amount ?? 0) > remainingOf(r.periodId));
  const valid = allocated > 0 && regular >= 0 && !overRow && (mode === "create" ? from !== "" : picked !== undefined);
  const free = open.filter((p) => !rows.some((r) => r.periodId === p.id));
  const set = (k: number, patch: Partial<AllocRow>) => setRows(rows.map((r) => (r.k === k ? { ...r, ...patch } : r)));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const allocations = rows.filter((r) => (r.amount ?? 0) > 0).map((r) => ({ periodId: r.periodId, amount: r.amount ?? 0 }));
    const r = await act.run(() =>
      api.recordInstallmentPayment(plan.id, { key, create: mode === "create" ? { fromAccountId: from, amount: transfer ?? 0, paidOn, note } : undefined, existingTransactionId: mode === "existing" ? existingId : undefined, allocations }),
    );
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("installments.pay")} description={t("installments.payHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" data-testid="payment-form">
        <ErrorAlert error={act.error ?? linkable.error} />
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as "create" | "existing")} aria-label={t("installments.source")} className="self-start">
          <ToggleGroupItem value="create" className="h-8 w-auto px-3 text-sm">
            {t("installments.newTransfer")}
          </ToggleGroupItem>
          <ToggleGroupItem value="existing" className="h-8 w-auto px-3 text-sm">
            {t("installments.existingTransfer")}
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === "create" ? (
          <>
            <SelectField label={t("installments.fromAccount")} value={from} onValueChange={setFrom} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
            <MoneyField label={t("installments.transferAmount")} value={transfer} onValueChange={setTransfer} currency={plan.currency} shorthand locale={lang} hint={t("installments.transferHint")} />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("form.date")}</span>
              <DatePicker value={paidOn} onChange={(v) => setPaidOn(v || paidOn)} max={today()} locale={lang} clearable={false} aria-label={t("form.date")} />
            </div>
            <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </>
        ) : (
          <>
            <SelectField
              label={t("installments.transfer")}
              value={existingId}
              onValueChange={setExistingId}
              hint={linkable.data && linkable.data.length === 0 ? t("installments.noTransfer") : undefined}
              options={(linkable.data ?? []).map((x) => ({
                value: x.transactionId,
                label: `${formatDate(x.occurredOn, i18n.resolvedLanguage)} · ${accountName(x.fromAccountId)} · ${money(x.amount, plan.currency)}`,
                detail: t("installments.unallocated", { amount: money(x.unallocated, plan.currency) }),
              }))}
            />
          </>
        )}
        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium">{t("installments.allocations")}</span>
          {rows.map((r) => {
            const p = plan.periods.find((x) => x.id === r.periodId);
            const over = (r.amount ?? 0) > remainingOf(r.periodId);
            return (
              <div key={r.k} className="flex items-end gap-2" data-testid="allocation-row">
                <div className="min-w-0 flex-1">
                  <SelectField
                    label={t("installments.period")}
                    value={r.periodId}
                    onValueChange={(v) => set(r.k, { periodId: v, amount: remainingOf(v) })}
                    options={[...(p ? [p] : []), ...free].map((x) => ({ value: x.id, label: `#${x.seq} · ${formatDate(x.dueOn, lang)}`, detail: money(x.remaining, plan.currency) }))}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <MoneyField
                    label={t("form.amount")}
                    value={r.amount}
                    onValueChange={(v) => set(r.k, { amount: v })}
                    currency={plan.currency}
                    shorthand
                    locale={lang}
                    error={over ? t("installments.overRemaining", { amount: money(remainingOf(r.periodId), plan.currency) }) : undefined}
                  />
                </div>
                {rows.length > 1 ? (
                  <Button type="button" variant="ghost" size="icon" title={t("installments.removeRow")} aria-label={t("installments.removeRow")} onClick={() => setRows(rows.filter((x) => x.k !== r.k))}>
                    <X aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            );
          })}
          {free.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => {
                const f = free[0]!;
                setRows([...rows, { k: next, periodId: f.id, amount: f.remaining }]);
                setNext(next + 1);
              }}
              data-testid="add-allocation"
            >
              <Plus aria-hidden="true" />
              {t("installments.addPeriod")}
            </Button>
          ) : null}
        </div>
        <p role="status" className={cn("text-sm font-medium", regular < 0 && "text-destructive")} data-testid="allocation-summary">
          {regular < 0 ? t("installments.overTransfer", { amount: money(total, plan.currency) }) : t("installments.allocatedLine", { allocated: money(allocated, plan.currency), regular: money(regular, plan.currency) })}
        </p>
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("installments.pay")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** The merchant debits the account of the plan for one period: an expense that adds to the card or reduces a bank balance. */
function ChargeDialog({ plan, period, onClose }: { plan: InstallmentPlan; period: InstallmentPeriod; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, categories, reload, today, money } = useFinanceContext();
  const act = useAction();
  const lang = i18n.resolvedLanguage;
  const expense = categories.filter((c) => c.kind === "expense" && !c.archived);
  const targets = accounts.filter((a) => !a.archived && a.canWrite && a.currency === plan.currency && (a.id === plan.accountId || a.id === plan.chargeAccountId || !a.liability));
  const [accountId, setAccountId] = useState(plan.chargeAccountId || plan.accountId);
  const [categoryId, setCategoryId] = useState(expense[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!categoryId || !accountId) return;
    if (await act.run(() => api.recordInstallmentCharge(period.id, { key, chargedOn: date, amount: period.amountDue, categoryId, accountId, note }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("installments.recordCharge")} description={t("installments.chargeHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" data-testid="charge-form">
        <ErrorAlert error={act.error} />
        <MoneyField label={t("form.amount")} value={period.amountDue} onValueChange={() => undefined} currency={plan.currency} locale={lang} disabled hint={t("installments.chargeAmountHint")} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("form.date")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || date)} max={today()} locale={lang} clearable={false} aria-label={t("form.date")} />
        </div>
        <SelectField label={t("form.category")} value={categoryId} onValueChange={setCategoryId} options={expense.map((c) => ({ value: c.id, label: c.name }))} />
        <SelectField
          label={t("installments.chargedTo")}
          value={accountId}
          onValueChange={setAccountId}
          options={targets.map((a) => ({ value: a.id, label: `${a.name} · ${t(`accounts.types.${a.type}`)}`, detail: a.liability ? t("installments.addsToCard") : t("installments.reducesBank") }))}
        />
        <p className="text-xs text-muted-foreground">{money(period.amountDue, plan.currency)}</p>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!categoryId || !accountId}>
            {t("installments.recordCharge")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Pays the plan off early: what the bank demands is typed, and checked against principal + interest + fee before anything is sent. */
function SettleDialog({ plan, onClose }: { plan: InstallmentPlan; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, accountName, workspace, reload, today, money } = useFinanceContext();
  const act = useAction();
  const lang = i18n.resolvedLanguage;
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === plan.currency);
  const [settledOn, setSettledOn] = useState(today());
  const preview = useLoad(() => api.previewInstallmentSettlement(plan.id, settledOn), [api, plan.id, settledOn]);
  const [principal, setPrincipal] = useState<number | null>(null);
  const [billed, setBilled] = useState<number | null>(null);
  const [waived, setWaived] = useState<number | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [treatment, setTreatment] = useState<"charged_to_card" | "paid_from_bank">("charged_to_card");
  const [actual, setActual] = useState<number | null>(null);
  const [mode, setMode] = useState<"create" | "existing">("create");
  const [funding, setFunding] = useState(usable[0]?.id ?? "");
  const [existingId, setExistingId] = useState("");
  const [key] = useState(newKey);
  const linkable = useLoad(() => (mode === "existing" ? api.linkableTransfers(plan.id) : Promise.resolve([])), [api, plan.id, mode]);
  const remaining = preview.data?.remainingPrincipal ?? plan.remainingPrincipal;
  const ps = principal ?? remaining;
  const sum = ps + (billed ?? 0) + (fee ?? 0);
  const match = actual !== null && actual === sum;
  const transfer = (actual ?? 0) - (treatment === "paid_from_bank" ? (fee ?? 0) : 0);
  const overWaive = preview.data !== undefined && (waived ?? 0) > preview.data.remainingFutureInterest;
  const overPrincipal = ps > remaining;
  const valid = preview.data !== undefined && match && ps > 0 && !overWaive && !overPrincipal && (mode === "create" ? funding !== "" : existingId !== "");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || actual === null) return;
    const r = await act.run(() =>
      api.settleInstallmentPlan(plan.id, {
        key,
        settledOn,
        principalSettled: ps,
        interestBilled: billed ?? 0,
        interestWaived: waived ?? 0,
        fee: fee ?? 0,
        feeTreatment: treatment,
        actual,
        create: mode === "create" ? { fundingAccountId: funding, paidOn: settledOn } : undefined,
        existingTransactionId: mode === "existing" ? existingId : undefined,
      }),
    );
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("installments.settle")} description={t("installments.settleHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" data-testid="settle-form">
        <ErrorAlert error={act.error ?? preview.error ?? linkable.error} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("installments.settledOn")}</span>
          <DatePicker value={settledOn} onChange={(v) => setSettledOn(v || settledOn)} max={today()} locale={lang} clearable={false} aria-label={t("installments.settledOn")} />
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" data-testid="settle-preview">
          <dt className="text-muted-foreground">{t("installments.remainingPrincipal")}</dt>
          <dd className="text-right tabular-nums">{money(remaining, plan.currency)}</dd>
          <dt className="text-muted-foreground">{t("installments.remainingInterest")}</dt>
          <dd className="text-right tabular-nums">{money(preview.data?.remainingFutureInterest ?? 0, plan.currency)}</dd>
        </dl>
        <MoneyField
          label={t("installments.principalSettled")}
          value={principal ?? remaining}
          onValueChange={setPrincipal}
          currency={plan.currency}
          shorthand
          locale={lang}
          error={overPrincipal ? t("installments.overRemaining", { amount: money(remaining, plan.currency) }) : undefined}
        />
        {ps < remaining ? (
          <p className="text-sm text-warning-ink" role="note" data-testid="settle-warning">
            {t("installments.unadjusted", { amount: money(remaining - ps, plan.currency) })}{" "}
            <Link to={`/w/${workspace.id}/accounts/${plan.accountId}`} className="underline">
              {t("installments.adjustLink")}
            </Link>
          </p>
        ) : null}
        <MoneyField label={t("installments.interestBilled")} value={billed} onValueChange={setBilled} currency={plan.currency} shorthand locale={lang} />
        <MoneyField
          label={t("installments.interestWaived")}
          value={waived}
          onValueChange={setWaived}
          currency={plan.currency}
          shorthand
          locale={lang}
          error={overWaive ? t("installments.overRemaining", { amount: money(preview.data?.remainingFutureInterest ?? 0, plan.currency) }) : undefined}
        />
        <MoneyField label={t("installments.settleFee")} value={fee} onValueChange={setFee} currency={plan.currency} shorthand locale={lang} />
        <SelectField
          label={t("installments.feeTreatmentLabel")}
          value={treatment}
          onValueChange={(v) => setTreatment(v as "charged_to_card" | "paid_from_bank")}
          options={(["charged_to_card", "paid_from_bank"] as const).map((x) => ({ value: x, label: t(`installments.feeTreatment.${x}`) }))}
        />
        <MoneyField label={t("installments.actual")} value={actual} onValueChange={setActual} currency={plan.currency} shorthand locale={lang} />
        <p role="status" className={cn("text-sm", actual !== null && !match ? "font-medium text-destructive" : "text-muted-foreground")} data-testid="settle-check">
          {actual === null
            ? t("installments.sumLine", { sum: money(sum, plan.currency) })
            : match
              ? t("installments.sumOk", { sum: money(sum, plan.currency) })
              : t("installments.sumMismatch", { sum: money(sum, plan.currency), actual: money(actual, plan.currency) })}
        </p>
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as "create" | "existing")} aria-label={t("installments.source")} className="self-start">
          <ToggleGroupItem value="create" className="h-8 w-auto px-3 text-sm">
            {t("installments.newTransfer")}
          </ToggleGroupItem>
          <ToggleGroupItem value="existing" className="h-8 w-auto px-3 text-sm">
            {t("installments.existingTransfer")}
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === "create" ? (
          <>
            <SelectField label={t("installments.fundingAccount")} value={funding} onValueChange={setFunding} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
            <p className="text-sm" data-testid="settle-transfer">
              {t("installments.settleTransfer", { transfer: money(Math.max(0, transfer), plan.currency), account: accountName(funding), fee: money(fee ?? 0, plan.currency), treatment: t(`installments.feeTreatmentShort.${treatment}`) })}
            </p>
          </>
        ) : (
          <SelectField
            label={t("installments.transfer")}
            value={existingId}
            onValueChange={setExistingId}
            hint={linkable.data && linkable.data.length === 0 ? t("installments.noTransfer") : undefined}
            options={(linkable.data ?? []).map((x) => ({
              value: x.transactionId,
              label: `${formatDate(x.occurredOn, i18n.resolvedLanguage)} · ${accountName(x.fromAccountId)} · ${money(x.amount, plan.currency)}`,
              detail: t("installments.unallocated", { amount: money(x.unallocated, plan.currency) }),
            }))}
          />
        )}
        <p className="text-sm font-medium" data-testid="settle-summary">
          {t("installments.settleSummary", { interest: money(billed ?? 0, plan.currency), fee: money(fee ?? 0, plan.currency) })}
        </p>
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("installments.settle")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

type Dialog = { kind: "pay" | "charge"; period: InstallmentPeriod } | { kind: "settle" };

/** One installment plan: where it stands, its periods and what can be done with each; a plan moves no money by itself. */
export function InstallmentDetail() {
  const { planId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { api, tick, reload, workspace, canWrite, money, accountName } = useFinanceContext();
  const narrow = useNarrow();
  const res = useLoad(() => api.installmentPlan(planId), [api, planId, tick]);
  const origin = res.data?.originalTransactionId;
  const purchase = useLoad(() => (origin ? api.transaction(origin).catch(() => undefined) : Promise.resolve(undefined)), [api, origin, tick]);
  const [dialog, setDialog] = useState<Dialog>();
  const act = useAction();
  const [incomplete, setIncomplete] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  if (res.loading) return <Loading />;
  if (!res.data) return <ErrorAlert error={res.error} />;
  const plan = res.data;
  const lang = i18n.resolvedLanguage;
  const active = plan.status === "active";
  // the switch says it; the read-only line is for a plan that cannot be changed
  const showSwitch = canWrite && active;
  const upfront = plan.planType === "bank_conversion" || plan.collectionMethod === "full_upfront";
  const monthly = plan.collectionMethod === "monthly_charges";
  async function run(fn: () => Promise<unknown>, message?: string) {
    if (message && !(await confirm({ message }))) return;
    if (await act.run(() => fn().then(() => true))) reload();
  }
  const settlement = plan.settlement;
  async function toggleBusinessDay(on: boolean) {
    if (!(await confirm({ message: t(on ? "installments.nextBusinessDayOnConfirm" : "installments.nextBusinessDayOffConfirm"), destructive: false }))) return;
    const r = await act.run(() => api.updateInstallmentPlan(plan, { name: plan.name, note: plan.note, nextBusinessDay: on }));
    if (r) {
      setIncomplete(on && !!r.calendarIncomplete);
      reload();
    }
  }
  const amountCell = (p: InstallmentPeriod) => (
    <div className="flex flex-col items-end gap-1">
      <span className="font-medium tabular-nums">{money(p.amountDue, plan.currency)}</span>
      {p.status === "partially_paid" ? (
        <>
          <span className="text-xs text-muted-foreground">{t("installments.partial", { paid: money(p.paid, plan.currency), remaining: money(p.remaining, plan.currency) })}</span>
          <Progress value={p.amountDue ? (p.paid / p.amountDue) * 100 : 0} tone="success" aria-label={t("installments.paidShare")} className="h-1.5 w-24" />
        </>
      ) : null}
    </div>
  );
  const actionsCell = (p: InstallmentPeriod) =>
    canWrite && active ? (
      <div className="flex flex-wrap justify-end gap-1">
        {p.status === "planned" && upfront && !p.historical ? (
          <Button variant="ghost" size="sm" className={ROW_ACTION} title={t("installments.markCharged")} onClick={() => void run(() => api.markInstallmentCharged(p.id))}>
            <ActionLabel icon={CircleCheck}>{t("installments.markCharged")}</ActionLabel>
          </Button>
        ) : null}
        {p.status === "planned" && monthly ? (
          <Button variant="ghost" size="sm" className={ROW_ACTION} title={t("installments.recordCharge")} onClick={() => setDialog({ kind: "charge", period: p })}>
            <ActionLabel icon={Receipt}>{t("installments.recordCharge")}</ActionLabel>
          </Button>
        ) : null}
        {(p.status === "charged" && p.paid === 0) || (monthly && p.status === "paid" && p.chargeTransactionId !== "" && p.allocations.length === 0) ? (
          <Button variant="ghost" size="sm" className={cn(tone.revert, ROW_ACTION)} title={t("installments.undoCharge")} onClick={() => void run(() => api.undoInstallmentCharge(p.id))}>
            <ActionLabel icon={Undo2}>{t("installments.undoCharge")}</ActionLabel>
          </Button>
        ) : null}
        {p.status === "charged" || p.status === "partially_paid" ? (
          <Button variant="ghost" size="sm" className={ROW_ACTION} title={t("installments.pay")} onClick={() => setDialog({ kind: "pay", period: p })}>
            <ActionLabel icon={Wallet}>{t("installments.pay")}</ActionLabel>
          </Button>
        ) : null}
        {isOpen(p) ? (
          <Button variant="ghost" size="sm" className={cn(tone.danger, ROW_ACTION)} title={t("installments.waive")} onClick={() => void run(() => api.waiveInstallment(p.id), t("installments.waiveConfirm"))}>
            <ActionLabel icon={Ban}>{t("installments.waive")}</ActionLabel>
          </Button>
        ) : null}
        {p.allocations.map((a) => (
          <Button
            key={a.id}
            variant="ghost"
            size="sm"
            className={cn(tone.revert, ROW_ACTION)}
            title={t("installments.undoPayment", { amount: money(a.amount, plan.currency) })}
            onClick={() => void run(() => api.undoInstallmentPayment(a.id), t("installments.undoPaymentConfirm"))}
          >
            <ActionLabel icon={Undo2}>{t("installments.undoPayment", { amount: money(a.amount, plan.currency) })}</ActionLabel>
          </Button>
        ))}
      </div>
    ) : null;
  return (
    <>
      {confirmDialog}
      {dialog?.kind === "pay" ? <PaymentDialog plan={plan} period={dialog.period} onClose={() => setDialog(undefined)} /> : null}
      {dialog?.kind === "charge" ? <ChargeDialog plan={plan} period={dialog.period} onClose={() => setDialog(undefined)} /> : null}
      {dialog?.kind === "settle" ? <SettleDialog plan={plan} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={`${t(`installments.planType.${plan.planType}`)} · ${accountName(plan.accountId)}`}
        actions={
          <>
            <div className="flex items-center gap-2">
              <Badge variant={plan.status === "active" ? (plan.overdueCount > 0 ? "destructive" : "warning") : plan.status === "settled" ? "success" : "secondary"}>{t(`installments.planStatus.${plan.status}`)}</Badge>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/w/${workspace.id}/accounts/${plan.accountId}`}>{t("common.back")}</Link>
              </Button>
            </div>
          </>
        }
      >
        {plan.name}
      </PageTitle>
      <ErrorAlert error={act.error} />
      <StatGrid>
        {[
          [t("installments.principal"), plan.principal],
          [t("installments.remainingPrincipal"), plan.remainingPrincipal],
          [t("installments.interestTotal"), plan.interestTotal],
          [t("installments.nextDue"), plan.nextDue],
        ].map(([label, v]) => (
          <StatCard key={label as string} label={label as string} compact={<Amount minor={v as number} currency={plan.currency} compact />}>
            <Amount minor={v as number} currency={plan.currency} />
          </StatCard>
        ))}
      </StatGrid>
      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-base">{t("installments.info")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-0.5 text-sm max-sm:[&>dd]:mb-2 sm:grid-cols-[auto_1fr] sm:gap-y-1" data-testid="plan-info">
            <dt className="text-muted-foreground">{t("installments.type")}</dt>
            <dd>{t(`installments.planType.${plan.planType}`)}</dd>
            {plan.collectionMethod ? (
              <>
                <dt className="text-muted-foreground">{t("installments.collection")}</dt>
                <dd>{t(`installments.collectionMethod.${plan.collectionMethod}`)}</dd>
              </>
            ) : null}
            {monthly && plan.chargeAccountId ? (
              <>
                <dt className="text-muted-foreground">{t("installments.chargeAccount")}</dt>
                <dd>{accountName(plan.chargeAccountId)}</dd>
              </>
            ) : null}
            {plan.fee > 0 ? (
              <>
                <dt className="text-muted-foreground">{t("installments.fee")}</dt>
                <dd>{`${money(plan.fee, plan.currency)}${plan.feeTreatment ? ` · ${t(`installments.feeTreatment.${plan.feeTreatment}`)}` : ""}`}</dd>
              </>
            ) : null}
            {showSwitch ? null : (
              <>
                <dt className="text-muted-foreground">{t("installments.nextBusinessDay")}</dt>
                <dd data-testid="plan-next-business-day">{plan.nextBusinessDay ? t("installments.on") : t("installments.off")}</dd>
              </>
            )}
            <dt className="text-muted-foreground">{t("installments.progress")}</dt>
            <dd>
              {`${plan.progressDone}/${plan.count}`}
              {plan.imported ? ` · ${t("installments.imported", { count: plan.paidCountAtImport })}` : ""}
            </dd>
            {plan.originalTransactionId ? (
              <>
                <dt className="text-muted-foreground">{t("installments.purchase")}</dt>
                <dd>{purchase.data ? `${formatDate(purchase.data.occurredOn, lang)} · ${purchase.data.note || accountName(purchase.data.accountId)} · ${money(purchase.data.amount, purchase.data.currency)}` : t("installments.linked")}</dd>
              </>
            ) : null}
            {plan.note ? (
              <>
                <dt className="text-muted-foreground">{t("form.note")}</dt>
                <dd>{plan.note}</dd>
              </>
            ) : null}
          </dl>
          {showSwitch ? <SwitchRow label={t("installments.nextBusinessDay")} hint={t("installments.nextBusinessDayEditHint")} checked={plan.nextBusinessDay} onChange={(v) => void toggleBusinessDay(v)} /> : null}
          {incomplete ? (
            <p className="text-sm text-warning-ink" role="status" data-testid="calendar-incomplete">
              {t("installments.calendarIncomplete")}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">{t("installments.noMoneyNote")}</p>
        </CardContent>
      </Card>
      {settlement ? (
        <Card data-testid="settlement-card">
          <CardHeader className="pb-1">
            <CardTitle className="text-base">{t("installments.settlement")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm">
            <span>
              {t("installments.settlementLine", {
                date: formatDate(settlement.settledOn, lang),
                principal: money(settlement.principalSettled, plan.currency),
                interest: money(settlement.interestBilled, plan.currency),
                fee: money(settlement.fee, plan.currency),
                actual: money(settlement.actual, plan.currency),
              })}
            </span>
            {settlement.balanceAdjustmentNeeded > 0 ? (
              <span className="text-warning-ink" data-testid="settlement-adjust">
                {t("installments.unadjusted", { amount: money(settlement.balanceAdjustmentNeeded, plan.currency) })}{" "}
                <Link to={`/w/${workspace.id}/accounts/${plan.accountId}`} className="underline">
                  {t("installments.adjustLink")}
                </Link>
              </span>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      {canWrite ? (
        <Actions>
          {active ? (
            <Button className={ROW_ACTION} title={t("installments.settle")} onClick={() => setDialog({ kind: "settle" })} data-testid="settle">
              <ActionLabel icon={Flag}>{t("installments.settle")}</ActionLabel>
            </Button>
          ) : null}
          {settlement?.canUndo ? (
            <Button variant="outline" className={cn(tone.revert, ROW_ACTION)} title={t("installments.undoSettlement")} onClick={() => void run(() => api.undoInstallmentSettlement(plan.id), t("installments.undoSettlementConfirm"))}>
              <ActionLabel icon={Undo2}>{t("installments.undoSettlement")}</ActionLabel>
            </Button>
          ) : null}
          {active ? (
            <Button variant="ghost" className={cn(tone.danger, ROW_ACTION)} title={t("installments.cancel")} onClick={() => void run(() => api.cancelInstallmentPlan(plan.id), t("installments.cancelConfirm"))}>
              <ActionLabel icon={Ban}>{t("installments.cancel")}</ActionLabel>
            </Button>
          ) : null}
        </Actions>
      ) : null}
      <h2 className="text-lg font-semibold">{t("installments.periods")}</h2>
      {narrow ? (
        // a phone has no room for a table: one card per period, the amount at the right and the actions under
        <ul className="flex flex-col gap-2" data-testid="periods-list">
          {plan.periods.length === 0 ? <li className="py-6 text-center text-sm text-muted-foreground">{t("installments.noPeriods")}</li> : null}
          {plan.periods.map((p) => (
            <li key={p.id} className="ui-glass flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-(--shadow-card)">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-sm">
                    <span className="font-semibold">#{p.seq}</span> · {formatDate(p.dueOn, lang)}
                  </span>
                  <PeriodBadges p={p} />
                </div>
                {amountCell(p)}
              </div>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                {[
                  [t("installments.principal"), p.principal],
                  [t("installments.interest"), p.interest],
                  [t("installments.fee"), p.fee],
                ]
                  .filter(([, v]) => (v as number) > 0)
                  .map(([label, v]) => (
                    <span key={label as string}>{`${label as string} ${money(v as number, plan.currency)}`}</span>
                  ))}
              </div>
              {actionsCell(p)}
            </li>
          ))}
        </ul>
      ) : (
        <DataTable
          empty={t("installments.noPeriods")}
          rows={plan.periods}
          rowKey={(p) => p.id}
          columns={[
            {
              header: "#",
              cell: (p) => (
                <div>
                  <span className="font-medium">{p.seq}</span> · {formatDate(p.dueOn, lang)}
                  {/* a phone has no room for more columns: the parts of the amount go under the date */}
                  <div className="text-xs text-muted-foreground sm:hidden">
                    {[
                      [t("installments.principal"), p.principal],
                      [t("installments.interest"), p.interest],
                      [t("installments.fee"), p.fee],
                    ]
                      .filter(([, v]) => (v as number) > 0)
                      .map(([label, v]) => (
                        <div key={label as string}>{`${label as string} ${money(v as number, plan.currency)}`}</div>
                      ))}
                  </div>
                </div>
              ),
            },
            { header: t("installments.statusLabel"), cell: (p) => <PeriodBadges p={p} /> },
            { header: t("installments.principal"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.principal, plan.currency) },
            { header: t("installments.interest"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.interest + p.fee, plan.currency) },
            {
              header: t("installments.amountDue"),
              className: "text-right",
              cell: amountCell,
            },
            {
              header: <span className="sr-only">{t("common.actions")}</span>,
              className: "text-right",
              cell: actionsCell,
            },
          ]}
        />
      )}
    </>
  );
}
