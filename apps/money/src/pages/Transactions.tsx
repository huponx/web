import {
  ActionLabel,
  Actions,
  Amount,
  Badge,
  cn,
  Button,
  Collapse,
  DatePicker,
  ErrorAlert,
  LoadMore,
  MoneyField,
  Loading,
  MonthStepper,
  FitText,
  Popover,
  PopoverContent,
  PopoverTrigger,
  PageTitle,
  ResponsiveDialog,
  ROW_ACTION,
  SelectField,
  SplitButton,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  tone,
  useAction,
  useConfirm,
  StickyBar,
  useLoad,
  usePaged,
  usePickerMode,
  useToast,
} from "@huponx/ui-kit";
import { CircleCheck, Pencil, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CompleteDialog } from "../components/CompleteDialog";
import { SavingsUseLines } from "../components/GoalUseField";
import { DayTotals } from "../components/DayTotals";
import { TransactionLine } from "../components/TransactionRow";
import { Hidden, useFinanceContext } from "../context";
import { newKey } from "../finance";
import { dayTotals } from "../lib/dayTotals";
import type { Split, Transaction, TxStatus, TxType } from "../finance";

function RefundDialog({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, categoryName, money } = useFinanceContext();
  const act = useAction();
  const left = tx.amount - tx.refunded;
  const [amount, setAmount] = useState<number | null>(left);
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || amount <= 0 || amount > left) return;
    // the categories of the purchase, scaled to the refund; the last one takes the rounding
    const total = tx.splits.reduce((s, x) => s + x.amount, 0);
    let rest = amount;
    const splits: Split[] = tx.splits
      .map((s, i) => {
        const part = i === tx.splits.length - 1 ? rest : Math.min(rest, Math.round((s.amount * amount) / total));
        rest -= part;
        return { categoryId: s.categoryId, amount: part };
      })
      .filter((s) => s.amount > 0);
    const r = await act.run(() => api.createRefund({ key, of: tx.id, amount, date: new Date().toISOString().slice(0, 10), note, splits }));
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("transactions.refundTitle")} description={t("transactions.refundHint", { categories: tx.splits.map((s) => categoryName(s.categoryId)).join(", ") })}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={tx.currency} shorthand locale={i18n.resolvedLanguage} hint={t("transactions.refundLeft", { amount: money(left, tx.currency) })} />
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || amount > left}>
            {t("transactions.refund")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function EditDialog({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, categories, accounts, members, family } = useFinanceContext();
  const act = useAction();
  const [amount, setAmount] = useState<number | null>(tx.amount);
  const [note, setNote] = useState(tx.note);
  const [date, setDate] = useState(tx.occurredOn);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [paidBy, setPaidBy] = useState(tx.paidBy);
  const [rows, setRows] = useState(tx.splits.map((s) => ({ categoryId: s.categoryId, amount: s.amount as number | null })));
  const cats = categories.filter((c) => c.kind === (tx.type === "income" ? "income" : "expense") && (!c.archived || rows.some((r) => r.categoryId === c.id)));
  const assigned = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || amount <= 0) return;
    const splits = rows.length === 1 ? [{ categoryId: rows[0]!.categoryId, amount }] : rows.map((r) => ({ categoryId: r.categoryId, amount: r.amount ?? 0 }));
    const r = await act.run(() => api.updateTransaction(tx, { accountId, amount, date, note, paidBy, splits }));
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("transactions.edit")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField
          label={t("form.amount")}
          value={amount}
          onValueChange={(v) => {
            setAmount(v);
            if (rows.length === 1) setRows([{ ...rows[0]!, amount: v }]);
          }}
          currency={tx.currency}
          shorthand
          locale={i18n.resolvedLanguage}
        />
        {rows.map((r, i) => (
          <div key={i} className={rows.length > 1 ? "grid grid-cols-[1fr_9rem] gap-2" : undefined}>
            <SelectField label={t("form.category")} value={r.categoryId} onValueChange={(v) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, categoryId: v } : x)))} options={cats.map((c) => ({ value: c.id, label: c.name }))} />
            {rows.length > 1 ? <MoneyField label={t("form.amount")} value={r.amount} onValueChange={(v) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, amount: v } : x)))} currency={tx.currency} /> : null}
          </div>
        ))}
        {rows.length > 1 && assigned !== (amount ?? 0) ? (
          <p role="alert" className="text-sm text-destructive">
            {t("form.splitRemaining")}
          </p>
        ) : null}
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={accounts.filter((a) => a.currency === tx.currency && (!a.archived || a.id === accountId)).map((a) => ({ value: a.id, label: a.name }))} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("form.date")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || tx.occurredOn)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("form.date")} />
        </div>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {family ? <SelectField label={t("form.paidBy")} value={paidBy} onValueChange={setPaidBy} options={members.map((m) => ({ value: m.userId, label: m.displayName || m.email }))} /> : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={rows.length > 1 && assigned !== (amount ?? 0)}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function TransactionDetailDialog({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { categoryName, accountName, memberName, family, money } = useFinanceContext();
  const kind = tx.type === "income" || tx.type === "refund" ? "in" : tx.type === "expense" ? "out" : "neutral";
  const status = tx.voided ? "voided" : tx.status === "planned" ? "planned" : "posted";
  const note = tx.debtPaymentId ? t("transactions.debtPaymentNote", { name: tx.debtCounterparty }) : tx.note;
  const [y, m, d] = tx.occurredOn.split("-").map(Number) as [number, number, number];
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "full" }).format(new Date(y, m - 1, d));
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t("transactions.type"), value: <Badge variant="outline">{t(tx.type === "refund" ? "transactions.refund" : `form.${tx.type}`)}</Badge> },
    { label: t("form.amount"), value: <Amount minor={tx.amount} currency={tx.currency} kind={kind} className="font-semibold" /> },
    { label: t("form.date"), value: date },
    { label: t("transactions.status"), value: t(`transactions.${status}`) },
    ...(tx.type === "transfer"
      ? [
          { label: t("form.from"), value: tx.maskedFrom ? t("common.privateAccount") : accountName(tx.fromAccountId) },
          { label: t("form.to"), value: tx.maskedTo ? t("common.privateAccount") : accountName(tx.toAccountId) },
          ...(tx.fee > 0 ? [{ label: t("form.fee"), value: money(tx.fee, tx.currency) }] : []),
        ]
      : [{ label: t("form.account"), value: accountName(tx.accountId) }]),
    ...(note ? [{ label: t("form.note"), value: note }] : []),
    ...(family ? [{ label: t("form.paidBy"), value: memberName(tx.paidBy) }] : []),
    ...(tx.source?.type === "BILL_PAYMENT"
      ? [
          {
            label: t("transactions.source"),
            value: (
              <Badge variant="outline" data-testid="tx-source">
                {t("transactions.sourceBill")}
              </Badge>
            ),
          },
        ]
      : []),
    ...(tx.refunded > 0 ? [{ label: t("transactions.refund"), value: t("transactions.refunded", { done: money(tx.refunded, tx.currency), total: money(tx.amount, tx.currency) }) }] : []),
  ];
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("transactions.detailTitle")}>
      <div className="flex flex-col gap-3" data-testid="tx-detail">
        <dl className="flex flex-col gap-2 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">{r.label}</dt>
              <dd className="min-w-0 text-right break-words">{r.value}</dd>
            </div>
          ))}
        </dl>
        <SavingsUseLines uses={tx.savingsUses} currency={tx.currency} className="flex flex-col gap-1 border-t pt-3 text-sm" />
        {tx.type !== "transfer" && tx.splits.length > 0 ? (
          <div className="flex flex-col gap-2 border-t pt-3">
            <span className="text-sm font-medium">{t("form.category")}</span>
            <ul className="flex flex-col gap-1.5 text-sm">
              {tx.splits.map((s, i) => (
                <li key={i} className="flex items-start justify-between gap-4">
                  <span className="min-w-0">
                    {categoryName(s.categoryId)}
                    {s.note ? <span className="block text-xs text-muted-foreground">{s.note}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums">{money(s.amount, tx.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

/** Every income, expense and transfer of the accounts the caller can see, newest first. */
export function Transactions() {
  const { t, i18n } = useTranslation();
  const ctx = useFinanceContext();
  const { api, month, setMonth, accounts, categories, members, family, tick, reload, userId, manager, canWrite, money, moneyCompact, currency, setQuickKind } = ctx;
  const [type, setType] = useState<TxType | "">("");
  // the quick add opens on the tab of the filter: Income, Expense or Transfer (a refund or none: its default)
  useEffect(() => {
    setQuickKind(type === "income" || type === "expense" || type === "transfer" ? type : undefined);
    return () => setQuickKind(undefined);
  }, [type, setQuickKind]);
  const [status, setStatus] = useState<TxStatus | "">("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  // a category of the other kind (or any, for a transfer) would match nothing: drop it with the change of kind
  const categoryOptions = categories.filter((c) => (type === "income" || type === "expense" ? c.kind === type : type !== "transfer"));
  function changeType(next: TxType | "") {
    setType(next);
    const keep = next === "income" || next === "expense" ? categories.find((c) => c.id === categoryId)?.kind === next : next !== "transfer";
    if (!keep) setCategoryId("");
  }
  const [memberId, setMemberId] = useState("");
  const [query, setQuery] = useState("");
  const [refund, setRefund] = useState<Transaction>();
  const [edit, setEdit] = useState<Transaction>();
  const [detail, setDetail] = useState<Transaction>();
  const [completing, setCompleting] = useState<Transaction>();
  const [showFilters, setShowFilters] = useState(false);
  const sheet = usePickerMode() === "sheet";
  const activeFilters = [status, accountId, categoryId, memberId, query.trim()].filter(Boolean).length;
  const clearFilters = () => {
    setStatus("");
    setAccountId("");
    setCategoryId("");
    setMemberId("");
    setQuery("");
  };
  const toast = useToast();
  const act = useAction();
  const { confirm, dialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  // with no status chosen the planned ones come first, nearest due date first, and the list below is what was posted
  const filter = { month, type, accountId, categoryId, memberId, query };
  const plannedPaged = usePaged((tok) => (status === "" ? api.transactions({ ...filter, status: "planned" }, tok) : Promise.resolve({ items: [], next: "" })), [api, month, type, status, accountId, categoryId, memberId, query, tick]);
  const paged = usePaged((tok) => api.transactions({ month, type, status: status || "posted", accountId, categoryId, memberId, query }, tok), [api, month, type, status, accountId, categoryId, memberId, query, tick]);
  const dash = useLoad(() => api.dashboard(month), [api, month, tick]);
  const summary = dash.data
    ? {
        balance: (dash.data.assets.find((m) => m.currency === currency)?.amount ?? 0) - (dash.data.liabilities.find((m) => m.currency === currency)?.amount ?? 0),
        spent: dash.data.expense.find((m) => m.currency === currency)?.amount ?? 0,
        left: dash.data.workspaceBudget.hasBudget ? dash.data.workspaceBudget.remaining : undefined,
      }
    : undefined;
  async function remove(tx: Transaction) {
    if (!(await confirm({ message: t("transactions.deleteConfirm") }))) return;
    const r = await act.run(() => (tx.type === "transfer" ? api.deleteTransfer(tx.id) : api.deleteTransaction(tx.id)));
    if (r) {
      reload();
      toast.show(t("transactions.deleted"), () => (tx.type === "transfer" ? api.undoTransfer(tx.id) : api.undoTransaction(tx.id)));
    }
  }
  const all = { value: "all", label: t("common.all") };
  const stepper = <MonthStepper value={month} onChange={setMonth} locale={i18n.resolvedLanguage} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />;
  // the list is newest first: one panel per day
  const dayGroups = (items: Transaction[]) =>
    items.reduce<{ date: string; items: Transaction[] }[]>((gs, tx) => {
      const last = gs[gs.length - 1];
      if (last && last.date === tx.occurredOn) last.items.push(tx);
      else gs.push({ date: tx.occurredOn, items: [tx] });
      return gs;
    }, []);
  // the last day of a list that has more pages may be half loaded: its totals would be wrong, so they wait
  const withTotals = (items: Transaction[], more: boolean, prefix: string) => {
    const gs = dayGroups(items);
    return gs.map((g, i) => ({ ...g, key: `${prefix}${g.date}`, planned: prefix !== "", totals: more && i === gs.length - 1 ? [] : dayTotals(g.items) }));
  };
  const groups = [...withTotals(plannedPaged.items ?? [], plannedPaged.next !== "", "p-"), ...withTotals(paged.items ?? [], paged.next !== "", "")];
  const dayLabel = (date: string) => {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    const day = new Date(y, m - 1, d);
    const diff = Math.round((new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime() - day.getTime()) / 86_400_000);
    if (diff === 0) return t("form.today");
    if (diff === 1) return t("form.yesterday");
    return new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: "long", day: "numeric", month: "long" }).format(day);
  };
  const filterFields = (
    <>
      <SelectField
        label={t("transactions.status")}
        value={status || "all"}
        onValueChange={(v) => setStatus(v === "all" ? "" : (v as TxStatus))}
        options={[all, { value: "planned", label: t("transactions.planned") }, { value: "posted", label: t("transactions.posted") }]}
      />
      <SelectField label={t("form.account")} value={accountId || "all"} onValueChange={(v) => setAccountId(v === "all" ? "" : v)} options={[all, ...accounts.map((a) => ({ value: a.id, label: a.name }))]} />
      <SelectField label={t("form.category")} value={categoryId || "all"} onValueChange={(v) => setCategoryId(v === "all" ? "" : v)} options={[all, ...categoryOptions.map((c) => ({ value: c.id, label: c.name }))]} disabled={type === "transfer"} />
      {family ? <SelectField label={t("transactions.member")} value={memberId || "all"} onValueChange={(v) => setMemberId(v === "all" ? "" : v)} options={[all, ...members.map((m) => ({ value: m.userId, label: m.displayName || m.email }))]} /> : null}
      <TextField label={t("transactions.search")} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
    </>
  );

  return (
    <>
      {dialog}
      {refund ? <RefundDialog tx={refund} onClose={() => setRefund(undefined)} /> : null}
      {detail ? <TransactionDetailDialog tx={detail} onClose={() => setDetail(undefined)} /> : null}
      {edit ? <EditDialog tx={edit} onClose={() => setEdit(undefined)} /> : null}
      {completing ? <CompleteDialog tx={completing} onClose={() => setCompleting(undefined)} /> : null}
      <PageTitle>{t("nav.transactions")}</PageTitle>
      {summary ? (
        <div className={cn("ui-glass grid divide-x rounded-xl border bg-card py-2.5 shadow-(--shadow-card)", summary.left === undefined ? "grid-cols-2" : "grid-cols-3")} data-testid="summary-strip">
          {[
            { key: "balance", label: t("transactions.balance"), value: summary.balance },
            { key: "spent", label: t("transactions.spent"), value: summary.spent },
            ...(summary.left !== undefined ? [{ key: "left", label: t("transactions.left"), value: summary.left }] : []),
          ].map((c) => (
            <div key={c.key} className="flex min-w-0 flex-col gap-0.5 px-3 first:pl-4 last:pr-4">
              {/* the name of a cell can be cut on a phone: a tap (or a hover) shows it whole */}
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" title={c.label} onClick={(e) => e.stopPropagation()} className="min-w-0 cursor-pointer appearance-none truncate border-0 bg-transparent p-0 text-left text-xs text-muted-foreground text-xs">
                    {c.label}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto px-3 py-2 text-xs whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {c.label}
                </PopoverContent>
              </Popover>
              {/* a long figure is written short to fit its cell; the balance is hidden until tapped, what was spent and what is left stay visible */}
              <span className={cn("text-sm font-bold tabular-nums sm:text-base", c.key === "left" && c.value < 0 && "text-destructive")}>
                <FitText compact={c.key === "balance" ? <Hidden>{moneyCompact(c.value)}</Hidden> : moneyCompact(c.value)}>{c.key === "balance" ? <Hidden>{money(c.value)}</Hidden> : money(c.value)}</FitText>
              </span>
              {c.key === "left" && summary.left !== undefined && summary.spent + summary.left > 0 ? (
                <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div className={cn("h-full rounded-full", summary.left < 0 ? "bg-destructive" : "bg-primary")} style={{ width: `${Math.min(100, Math.round((summary.spent / (summary.spent + summary.left)) * 100))}%` }} />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {/* the title and the summary scroll away; the month and the filters stay at the top (the offset cancels the padding of the page) */}
      <StickyBar className="flex flex-wrap items-center gap-2">
        {stepper}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <ToggleGroup type="single" value={type || "all"} onValueChange={(v) => changeType(v === "all" || !v ? "" : (v as TxType))} aria-label={t("transactions.type")} className="min-w-0 flex-1 sm:flex-none">
            {[
              { value: "all", label: t("common.all") },
              { value: "income", label: t("form.income") },
              { value: "expense", label: t("form.expense") },
              { value: "transfer", label: t("form.transfer") },
            ].map((o) => (
              <ToggleGroupItem key={o.value} value={o.value} className="h-8 w-auto flex-1 px-2 text-sm sm:flex-none sm:px-3">
                {o.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button type="button" variant="outline" size="sm" className="shrink-0" aria-expanded={showFilters} onClick={() => setShowFilters((o) => !o)} data-testid="toggle-filters">
            <SlidersHorizontal aria-hidden="true" />
            <span className="max-sm:sr-only">{t("transactions.filters")}</span>
            {activeFilters > 0 ? <Badge>{activeFilters}</Badge> : null}
          </Button>
        </div>
      </StickyBar>
      {sheet ? (
        // on a phone the filters are a bottom sheet, like the pickers and the forms of the app
        <ResponsiveDialog open={showFilters} onOpenChange={setShowFilters} title={t("transactions.filters")}>
          <div className="grid gap-4">{filterFields}</div>
          <div className="flex items-center justify-between gap-2 pt-1">
            {activeFilters > 0 ? (
              <Button variant="ghost" onClick={clearFilters}>
                {t("transactions.clearFilters")}
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => setShowFilters(false)}>{t("transactions.filtersDone")}</Button>
          </div>
        </ResponsiveDialog>
      ) : (
        <Collapse>{showFilters ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{filterFields}</div> : null}</Collapse>
      )}
      <ErrorAlert error={act.error} />
      {paged.loading ? <Loading /> : <ErrorAlert error={paged.error} />}
      <div className="flex flex-col gap-4" data-testid="tx-list">
        {paged.items && paged.items.length === 0 && (plannedPaged.items ?? []).length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{t("transactions.empty")}</p> : null}
        {groups.map((group) => (
          <section key={group.key} className="flex flex-col gap-1.5" aria-label={dayLabel(group.date)}>
            <div className="flex items-baseline justify-between gap-3 px-1">
              <h2 className="min-w-0 flex-1 truncate text-xs font-semibold tracking-wide text-muted-foreground uppercase">{dayLabel(group.date)}</h2>
              <DayTotals totals={group.totals} planned={group.planned} />
            </div>
            <div className="ui-glass divide-y overflow-hidden rounded-xl border bg-card shadow-(--shadow-card)">
              {group.items.map((tx) => (
                <TransactionLine
                  key={tx.id}
                  tx={tx}
                  flush
                  hideDate
                  onOpen={() => setDetail(tx)}
                  actions={
                    canWrite && !tx.voided && (tx.createdBy === userId || manager) ? (
                      tx.type === "income" || tx.type === "expense" ? (
                        <SplitButton
                          variant="outline"
                          testId="tx-actions"
                          compactOnMobile
                          menuLabel={t("common.more")}
                          actions={[
                            ...(tx.status === "planned" ? [{ key: "complete", label: t("transactions.complete"), icon: CircleCheck, onSelect: () => setCompleting(tx) }] : []),
                            { key: "edit", label: t("transactions.edit"), icon: Pencil, onSelect: () => setEdit(tx) },
                            ...(tx.type === "expense" && tx.refunded < tx.amount ? [{ key: "refund", label: t("transactions.refund"), icon: Undo2, onSelect: () => setRefund(tx) }] : []),
                            { key: "delete", label: t("common.delete"), icon: Trash2, destructive: true, onSelect: () => void remove(tx) },
                          ]}
                        />
                      ) : (
                        <>
                          {tx.status === "planned" ? (
                            <Button variant="outline" size="sm" className="shrink-0" onClick={() => setCompleting(tx)}>
                              <ActionLabel icon={CircleCheck}>{t("transactions.complete")}</ActionLabel>
                            </Button>
                          ) : null}
                          <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.danger}`} onClick={() => void remove(tx)}>
                            <ActionLabel icon={Trash2}>{t("common.delete")}</ActionLabel>
                          </Button>
                        </>
                      )
                    ) : null
                  }
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <LoadMore paged={paged} />
    </>
  );
}
