import {
  formatDate,
  Actions,
  Badge,
  Button,
  Card,
  CardContent,
  DatePicker,
  ErrorAlert,
  LoadMore,
  Loading,
  MoneyField,
  PageTitle,
  Progress,
  ResponsiveDialog,
  SelectField,
  SwitchRow,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  useAction,
  useLoad,
  usePaged,
  PerCurrency,
} from "@huponx/ui-kit";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { emptyLoanDraft, LoanTermsFields, loanModeOf, loanTermsOf, useLoanPreview } from "../components/LoanTermsFields";
import type { LoanDraft } from "../components/LoanTermsFields";
import { addMonths } from "../components/InstallmentParts";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Debt, DebtKind } from "../finance";

const today = () => new Date().toISOString().slice(0, 10);

export const statusVariant = (s: Debt["status"]) => (s === "overdue" ? "destructive" : s === "settled" ? "success" : s === "voided" ? "secondary" : "warning");

/** `initialKind`: the tab the user is on, so the form opens on the matching kind (still changeable). */
function NewDebt({ initialKind, onClose }: { initialKind: DebtKind; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload, money } = useFinanceContext();
  const act = useAction();
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite);
  const [kind, setKind] = useState<DebtKind>(initialKind);
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState(usable[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [existing, setExisting] = useState(false);
  const [paidBefore, setPaidBefore] = useState<number | null>(null);
  const [schedule, setSchedule] = useState<{ k: number; dueOn: string; principal: number | null }[]>([]);
  const [nextBD, setNextBD] = useState(false);
  // a loan paid monthly replaces the typed schedule: the terms give the periods
  const [monthly, setMonthly] = useState(false);
  const [loan, setLoan] = useState<LoanDraft>(() => emptyLoanDraft(addMonths(today(), 1)));
  const [key] = useState(newKey);
  const cur = accounts.find((a) => a.id === accountId)?.currency;
  const loanMode = loanModeOf(loan, existing);
  const terms = monthly ? loanTermsOf(loan, loanMode, date) : null;
  // by its contract the preview starts from the original principal, else from the amount that remains
  const preview = useLoanPreview({ principal: monthly ? amount : null, currency: cur ?? "VND", loan: terms, openedOn: date, original: existing && loanMode === "remaining" && amount !== null ? amount + (paidBefore ?? 0) : null });
  const contract = monthly && existing && loanMode === "contract";
  // the balance of a loan by its contract: the one the bank reports, else the one of the schedule
  const contractRemaining = contract ? (loan.remaining ?? preview.data?.remaining ?? null) : null;
  const loanError = contract && amount !== null && contractRemaining !== null && (contractRemaining <= 0 || contractRemaining > amount) ? t("debts.loan.remainingInvalid") : undefined;
  // an existing debt is entered as the original principal and what was paid back before; what remains is what is stored
  const paidNow = existing && !monthly ? (paidBefore ?? 0) : 0;
  const paidBeforeError = existing && !monthly && amount !== null && paidNow >= amount ? t("debts.paidBeforeTooMuch") : undefined;
  const remaining = existing && !monthly && amount !== null && !paidBeforeError ? amount - paidNow : null;
  const loanReady = !monthly || (!!terms && !loanError && (!contract || contractRemaining !== null));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !who.trim() || !accountId || paidBeforeError || !loanReady) return;
    if (
      await act.run(() =>
        api.createDebt({
          key,
          kind,
          counterparty: who.trim(),
          amount: contract ? (contractRemaining ?? amount) : (remaining ?? amount),
          accountId,
          date,
          due: monthly ? "" : due,
          note,
          existing,
          paidBefore: contract ? amount - (contractRemaining ?? amount) : existing ? (paidBefore ?? 0) : 0,
          schedule: monthly ? undefined : schedule.filter((r) => r.dueOn && r.principal).map((r) => ({ dueOn: r.dueOn, principal: r.principal ?? 0 })),
          loan: terms ?? undefined,
          nextBusinessDay: !monthly && !!due && nextBD,
        }),
      )
    ) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.new")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <ToggleGroup type="single" value={kind} onValueChange={(v) => v && setKind(v as DebtKind)} aria-label={t("debts.kind")} className="self-start">
          <ToggleGroupItem value="lend" className="h-8 w-auto px-3 text-sm">
            {t("debts.lend")}
          </ToggleGroupItem>
          <ToggleGroupItem value="borrow" className="h-8 w-auto px-3 text-sm">
            {t("debts.borrow")}
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{kind === "lend" ? t("debts.lendHint") : t("debts.borrowHint")}</p>
        <TextField label={t("debts.counterparty")} value={who} onChange={(e) => setWho(e.target.value)} maxLength={100} required autoFocus />
        <SwitchRow label={t("debts.existing")} hint={kind === "lend" ? t("debts.existingHintLend") : t("debts.existingHintBorrow")} checked={existing} onChange={setExisting} />
        {monthly && existing ? (
          <ToggleGroup type="single" value={loan.mode} onValueChange={(v) => v && setLoan({ ...loan, mode: v as "contract" | "remaining" })} aria-label={t("debts.loan.mode")} className="self-start">
            <ToggleGroupItem value="contract" className="h-8 w-auto px-3 text-sm">
              {t("debts.loan.fromContract")}
            </ToggleGroupItem>
            <ToggleGroupItem value="remaining" className="h-8 w-auto px-3 text-sm">
              {t("debts.loan.remainingOnly")}
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null}
        <MoneyField
          label={existing ? (monthly && loan.mode === "remaining" ? t("debts.remainingPrincipal") : t("debts.originalPrincipal")) : t("form.amount")}
          value={amount}
          onValueChange={setAmount}
          currency={cur ?? "VND"}
          shorthand
          locale={i18n.resolvedLanguage}
        />
        {existing && (!monthly || loanMode === "remaining") ? (
          <>
            <MoneyField label={kind === "lend" ? t("debts.collectedBefore") : t("debts.paidBefore")} value={paidBefore} onValueChange={setPaidBefore} currency={cur ?? "VND"} shorthand locale={i18n.resolvedLanguage} error={paidBeforeError} />
            {!monthly ? (
              <p className="text-sm text-muted-foreground" data-testid="debt-remaining">
                {t("debts.remainingLine", { amount: remaining === null ? "–" : money(remaining, cur ?? "VND") })}
              </p>
            ) : null}
          </>
        ) : null}
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("form.date")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || date)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("form.date")} />
        </div>
        <SwitchRow label={t("debts.loan.monthly")} hint={t("debts.loan.monthlyHint")} checked={monthly} onChange={setMonthly} />
        {monthly ? (
          <>
            {loanError ? <p className="text-sm text-destructive">{loanError}</p> : null}
            <LoanTermsFields draft={loan} onChange={setLoan} mode={loanMode} currency={cur ?? "VND"} openedOn={date} preview={preview} />
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("debts.due")}</span>
              <DatePicker value={due} onChange={(v) => setDue(v)} locale={i18n.resolvedLanguage} clearable={true} aria-label={t("debts.due")} />
            </div>
            <SwitchRow label={t("debts.loan.nextBusinessDay")} hint={t("installments.nextBusinessDayHint")} checked={nextBD} onChange={setNextBD} />
          </>
        )}
        {existing && !monthly ? (
          <div className="flex flex-col gap-2" data-testid="debt-schedule">
            <span className="text-sm font-medium">{t("debts.schedule")}</span>
            <p className="text-xs text-muted-foreground">{t("debts.scheduleHint")}</p>
            {schedule.map((r) => (
              <div key={r.k} className="flex items-end gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="text-xs text-muted-foreground">{t("debts.due")}</span>
                  <DatePicker value={r.dueOn} onChange={(v) => setSchedule(schedule.map((x) => (x.k === r.k ? { ...x, dueOn: v } : x)))} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("debts.scheduleDue")} />
                </div>
                <div className="min-w-0 flex-1">
                  <MoneyField label={t("debts.principal")} value={r.principal} onValueChange={(v) => setSchedule(schedule.map((x) => (x.k === r.k ? { ...x, principal: v } : x)))} currency={cur ?? "VND"} shorthand locale={i18n.resolvedLanguage} />
                </div>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSchedule(schedule.filter((x) => x.k !== r.k))}>
                  {t("installments.removeRow")}
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setSchedule([...schedule, { k: schedule.reduce((m, x) => Math.max(m, x.k), 0) + 1, dueOn: date, principal: null }])}>
              {t("debts.addScheduleRow")}
            </Button>
          </div>
        ) : null}
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || !who.trim() || !accountId || !loanReady}>
            {t("common.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

type DebtStatusFilter = "open" | "overdue" | "settled";

function DebtCard({ d }: { d: Debt }) {
  const { t, i18n } = useTranslation();
  const { workspace, money } = useFinanceContext();
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Link to={`/w/${workspace.id}/debts/${d.id}`} className="truncate font-medium hover:underline">
            {d.counterparty}
          </Link>
          <Badge variant={statusVariant(d.status)}>{t(`debts.status.${d.status}`)}</Badge>
        </div>
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>{t("debts.original", { amount: money(d.principal + d.paidBefore, d.currency) })}</span>
          <span className="font-medium text-foreground tabular-nums">{money(d.outstanding, d.currency)}</span>
        </div>
        <Progress value={d.principal + d.paidBefore ? ((d.principal + d.paidBefore - Math.min(d.principal + d.paidBefore, d.outstanding)) / (d.principal + d.paidBefore)) * 100 : 0} tone="success" aria-label={t("debts.paidShare")} className="h-1.5" />
        {d.dueOn ? <span className="text-xs text-muted-foreground">{t("debts.dueOn", { date: formatDate(d.dueOn, i18n.resolvedLanguage) })}</span> : null}
      </CardContent>
    </Card>
  );
}

/** The debts of one status, newest first, a page at a time. */
function DebtList({ kind, status, empty }: { kind: DebtKind; status: DebtStatusFilter; empty?: boolean }) {
  const { t } = useTranslation();
  const { api, tick } = useFinanceContext();
  const paged = usePaged((tok) => api.debts(kind, tok, status), [api, kind, status, tick]);
  return (
    <>
      {paged.loading ? <Loading /> : <ErrorAlert error={paged.error} />}
      {empty && paged.items && paged.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("debts.empty")}</p> : null}
      {paged.items && paged.items.length > 0 ? (
        <div className="flex flex-col gap-3">
          {paged.items.map((d) => (
            <DebtCard key={d.id} d={d} />
          ))}
        </div>
      ) : null}
      <LoadMore paged={paged} />
    </>
  );
}

/** Money lent to and borrowed from people, with their payments. A bank loan is not here: a credit card is an account. */
export function Debts() {
  const { t } = useTranslation();
  const { api, tick, canWrite } = useFinanceContext();
  // the tab and the switch live in the URL, so coming back from a debt (or after voiding it) lands on the same view
  const [params, setParams] = useSearchParams();
  const kind: DebtKind = params.get("kind") === "borrow" ? "borrow" : "lend";
  const showSettled = params.get("settled") === "1";
  const setView = (k: DebtKind, settled: boolean) => setParams(settled ? { kind: k, settled: "1" } : { kind: k }, { replace: true });
  const [creating, setCreating] = useState(false);
  // the totals of the service cover every open debt, the list only the pages loaded
  const all = useLoad(() => api.debts(kind, ""), [api, kind, tick]);
  const totals = all.data ? (kind === "lend" ? all.data.receivables : all.data.payables) : undefined;
  return (
    <>
      <PageTitle
        description={t("debts.hint")}
        actions={
          <>
            {canWrite ? (
              <Button onClick={() => setCreating(true)} data-testid="new-debt">
                <Plus aria-hidden="true" />
                {t("debts.new")}
              </Button>
            ) : null}
          </>
        }
      >
        {t("nav.debts")}
      </PageTitle>
      {creating ? <NewDebt initialKind={kind} onClose={() => setCreating(false)} /> : null}
      <Tabs value={kind} onValueChange={(v) => setView(v as DebtKind, showSettled)}>
        <TabsList>
          <TabsTrigger value="lend">{t("debts.receivable")}</TabsTrigger>
          <TabsTrigger value="borrow">{t("debts.payable")}</TabsTrigger>
        </TabsList>
      </Tabs>
      {totals ? (
        <p className="text-sm text-muted-foreground">
          {t("debts.outstanding")}: <PerCurrency list={totals} className="inline font-medium text-foreground" />
        </p>
      ) : null}
      <SwitchRow label={t("debts.showSettled")} checked={showSettled} onChange={(v) => setView(kind, v)} />
      {/* the ones still to settle come first (overdue before open), the settled ones, when asked for, after them */}
      <DebtList key={`overdue-${kind}`} kind={kind} status="overdue" />
      <DebtList key={`open-${kind}`} kind={kind} status="open" />
      {showSettled ? <DebtList key={`settled-${kind}`} kind={kind} status="settled" /> : null}
      {all.data && all.data.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("debts.empty")}</p> : null}
    </>
  );
}
