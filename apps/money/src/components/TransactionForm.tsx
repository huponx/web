import { Button, CategoryChips, cn, DatePicker, ErrorAlert, MoneyField, SelectField, TextField, ToggleGroup, ToggleGroupItem, useAction, isPhone, InlineMessage } from "@huponx/ui-kit";
import { Plus, Split as SplitIcon, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import { GoalUseField, goalUseInput, NO_GOAL } from "./GoalUseField";
import type { GoalUseDraft } from "./GoalUseField";
import { newKey } from "../finance";
import type { Split, Transaction } from "../finance";

export type FormKind = "expense" | "income" | "transfer";

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86_400_000));

export interface TransactionFormProps {
  initialKind?: FormKind;
  /** Called after a save with what was made and a way to take it back. */
  onSaved: (tx: Transaction, kind: FormKind, undo: () => Promise<unknown>) => void;
  /** The form is in the quick add: the first field takes the focus. */
  compact?: boolean;
  /** Shows "Save and add another" (the form keeps the kind, the account and the date). */
  another?: boolean;
  /** Called by "Save" when the form is not asked to stay. */
  onClose?: () => void;
}

/** What is wrong with the form and the field to write it under. */
type Problem = { field: "amount" | "from" | "to" | "account" | "category" | "split"; message: string };

/**
 * One form for every way in: amount first (shorthand 45k, 1.5tr), the category in one tap, the account that was used last,
 * today as the date. A split turns the category into rows that must add up to the amount. A transfer has two accounts and an
 * optional fee. The create calls carry an idempotency key that is kept across retries and changed when the request changes.
 */
export function TransactionForm({ initialKind = "expense", onSaved, compact, another, onClose }: TransactionFormProps) {
  const { t, i18n } = useTranslation();
  const ctx = useFinanceContext();
  const categoryLabels = {
    category: t("form.category"),
    choose: t("form.chooseCategory"),
    search: t("form.searchCategories"),
    noMatch: t("form.noCategoryMatch"),
    more: (count: number) => t("form.moreCategories", { count }),
  };
  const { api, quick, currency, family, members, userId } = ctx;
  const act = useAction();
  const [kind, setKind] = useState<FormKind>(initialKind);
  const writable = useMemo(() => quick.accounts.map((a) => a.account), [quick.accounts]);
  const [accountId, setAccountId] = useState(writable[0]?.id ?? "");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [splitting, setSplitting] = useState(false);
  const [rows, setRows] = useState<{ categoryId: string; amount: number | null }[]>([]);
  const [date, setDate] = useState(daysAgo(0));
  const [note, setNote] = useState("");
  const [paidBy, setPaidBy] = useState(quick.lastPayer || userId);
  const [fee, setFee] = useState<number | null>(null);
  // the goal whose money an expense or a transfer uses (optional)
  const [use, setUse] = useState<GoalUseDraft>(NO_GOAL);
  // a mistake of the form is written under the field it is about
  const [problem, setProblem] = useState<Problem | null>(null);
  const at = (f: Problem["field"]) => (problem?.field === f ? problem.message : undefined);
  const amountBox = useRef<HTMLDivElement>(null);
  const attempt = useRef<{ hash: string; key: string }>();

  // the account has to be one the kind can use: a credit card takes no income
  const accounts = writable.filter((a) => kind !== "income" || !a.liability);
  useEffect(() => {
    if (!accounts.some((a) => a.id === accountId)) setAccountId(accounts[0]?.id ?? "");
  }, [accounts, accountId]);
  // the sheet opens on the amount on a computer; on a phone the user chooses the field (the keyboard would cover the sheet)
  useEffect(() => {
    if (compact && !isPhone()) amountBox.current?.querySelector("input")?.focus();
  }, [compact]);

  // changing what the mistake is about takes the message away
  useEffect(() => setProblem(null), [kind, amount, categoryId, accountId, toId, rows]);
  // an income takes no money out of a goal; another account has other goals
  useEffect(() => setUse(NO_GOAL), [kind, accountId]);

  const cats = kind === "income" ? quick.income : quick.expense;
  const acct = accounts.find((a) => a.id === accountId);
  const cur = kind === "transfer" ? (writable.find((a) => a.id === accountId)?.currency ?? currency) : (acct?.currency ?? currency);
  const assigned = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const remaining = (amount ?? 0) - assigned;

  function startSplit() {
    setSplitting(true);
    setRows([
      { categoryId: categoryId || cats[0]?.id || "", amount: amount },
      { categoryId: "", amount: null },
    ]);
  }
  function stopSplit() {
    setSplitting(false);
    setRows([]);
  }
  const setRow = (i: number, patch: Partial<{ categoryId: string; amount: number | null }>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function reset() {
    setAmount(null);
    setNote("");
    setFee(null);
    setUse(NO_GOAL);
    setCategoryId("");
    stopSplit();
    setProblem(null);
  }

  // a goal gives money to what really happened: not to an income, not to what is planned for later
  const usable = kind !== "income" && date <= ctx.today();

  function build(): { run: () => Promise<Transaction>; hash: string; undo: (id: string) => Promise<unknown> } | Problem {
    const no = (field: Problem["field"], message: string): Problem => ({ field, message });
    if (amount === null || amount <= 0) return no("amount", t("form.amountRequired"));
    if (kind === "transfer") {
      if (!accountId) return no("from", t("form.chooseAccounts"));
      if (!toId) return no("to", t("form.chooseAccounts"));
      if (accountId === toId) return no("to", t("form.sameAccount"));
      const f = fee ?? 0;
      const body = { from: accountId, to: toId, amount, date, note, paidBy: family ? paidBy : undefined, fee: f, savingsUse: usable ? goalUseInput(use) : undefined };
      return { hash: JSON.stringify(["transfer", body]), run: () => api.createTransfer({ key: attempt.current!.key, ...body }), undo: (id) => api.deleteTransfer(id) };
    }
    if (!accountId) return no("account", t("form.chooseAccount"));
    let splits: Split[];
    if (splitting) {
      if (rows.some((r) => !r.categoryId || !r.amount || r.amount <= 0)) return no("split", t("form.splitRows"));
      if (new Set(rows.map((r) => r.categoryId)).size !== rows.length) return no("split", t("form.splitDuplicate"));
      if (remaining !== 0) return no("split", t("form.splitRemaining"));
      splits = rows.map((r) => ({ categoryId: r.categoryId, amount: r.amount ?? 0 }));
    } else {
      if (!categoryId) return no("category", t("form.categoryRequired"));
      splits = [{ categoryId, amount }];
    }
    const body = { type: kind, accountId, amount, date, note, paidBy: family ? paidBy : undefined, splits, savingsUse: usable ? goalUseInput(use) : undefined };
    return { hash: JSON.stringify(["tx", body]), run: () => api.createTransaction({ key: attempt.current!.key, ...body }), undo: (id) => api.deleteTransaction(id) };
  }

  async function save(e: FormEvent | undefined, stay: boolean) {
    e?.preventDefault();
    const b = build();
    if ("message" in b) {
      setProblem(b);
      return;
    }
    setProblem(null);
    // the same request keeps its key (a retry after a timeout writes once); another request takes a new one
    if (attempt.current?.hash !== b.hash) attempt.current = { hash: b.hash, key: newKey() };
    const tx = await act.run(b.run);
    if (!tx) return;
    attempt.current = undefined;
    ctx.reload();
    onSaved(tx, kind, () => b.undo(tx.id));
    if (stay) {
      reset();
      if (compact) amountBox.current?.querySelector("input")?.focus();
    } else onClose?.();
  }

  const accountOptions = accounts.map((a) => ({ value: a.id, label: a.name, detail: ctx.balanceLabel(a) }));
  const toOptions = writable.filter((a) => a.id !== accountId && a.currency === cur).map((a) => ({ value: a.id, label: a.name }));
  const lang = i18n.resolvedLanguage ?? "en";

  return (
    <form onSubmit={(e) => void save(e, false)} className="flex flex-col gap-4" data-testid="transaction-form" noValidate>
      <ToggleGroup type="single" value={kind} onValueChange={(v) => v && setKind(v as FormKind)} aria-label={t("form.kind")} className="w-full sm:w-auto sm:self-start">
        {(["expense", "income", "transfer"] as const).map((k) => (
          <ToggleGroupItem key={k} value={k} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none" data-testid={`kind-${k}`}>
            {t(`form.${k}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div ref={amountBox}>
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={cur} shorthand locale={lang} invalidMessage={t("form.amountInvalid")} hint={t("form.amountHint")} error={at("amount")} />
      </div>

      {kind !== "transfer" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className={splitting ? "sr-only" : "mb-2 text-sm font-medium"}>{t("form.category")}</legend>
          {splitting ? (
            <div className="flex flex-col gap-2">
              {rows.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_9rem_auto] items-end gap-2">
                  <SelectField
                    label={t("form.category")}
                    value={r.categoryId}
                    onValueChange={(v) => setRow(i, { categoryId: v })}
                    options={[{ value: "", label: "—" }, ...cats.map((c) => ({ value: c.id, label: c.name }))].filter((o) => o.value !== "")}
                  />
                  <MoneyField label={t("form.amount")} value={r.amount} onValueChange={(v) => setRow(i, { amount: v })} currency={cur} shorthand locale={lang} />
                  <Button type="button" variant="ghost" size="icon" aria-label={t("form.removeRow")} disabled={rows.length <= 2} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ))}
              {at("split") ? (
                <InlineMessage tone="error" size="sm">
                  {at("split")}
                </InlineMessage>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, { categoryId: "", amount: null }])} disabled={rows.length >= 20}>
                  <Plus aria-hidden="true" />
                  {t("form.addCategory")}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={remaining <= 0} onClick={() => setRows((rs) => rs.map((r, j) => (j === rs.length - 1 ? { ...r, amount: (r.amount ?? 0) + remaining } : r)))}>
                  {t("form.fillRemaining")}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={stopSplit}>
                  {t("form.oneCategory")}
                </Button>
                <span role="status" className={cn("tabular-nums", remaining === 0 ? "text-success-ink" : "text-muted-foreground")}>
                  {t("form.assigned", { assigned: ctx.money(assigned, cur), total: ctx.money(amount ?? 0, cur), remaining: ctx.money(remaining, cur) })}
                </span>
              </div>
            </div>
          ) : (
            <>
              <CategoryChips categories={cats} value={categoryId} onChange={setCategoryId} labels={categoryLabels} />
              {at("category") ? (
                <InlineMessage tone="error" size="sm">
                  {at("category")}
                </InlineMessage>
              ) : null}
              {/* splitting is its own action, apart from choosing a category */}
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={startSplit} disabled={cats.length < 2}>
                <SplitIcon aria-hidden="true" />
                {t("form.splitAcross")}
              </Button>
            </>
          )}
        </fieldset>
      ) : null}

      {kind === "transfer" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label={t("form.from")} value={accountId} onValueChange={setAccountId} options={accountOptions} error={at("from")} />
          <SelectField label={t("form.to")} value={toId} onValueChange={setToId} options={toOptions} error={at("to")} />
          <MoneyField label={t("form.fee")} hint={t("form.feeHint")} value={fee} onValueChange={setFee} currency={cur} shorthand locale={lang} />
        </div>
      ) : (
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={accountOptions} error={at("account")} />
      )}

      <GoalUseField accountId={accountId} currency={cur} cost={amount} value={use} onChange={setUse} hidden={!usable} />

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("form.date")}</span>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-44 flex-1">
            <DatePicker value={date} onChange={(v) => setDate(v || daysAgo(0))} locale={lang} clearable={false} aria-label={t("form.date")} />
          </div>
          <Button type="button" variant={date === daysAgo(0) ? "default" : "outline"} size="sm" onClick={() => setDate(daysAgo(0))}>
            {t("form.today")}
          </Button>
          <Button type="button" variant={date === daysAgo(1) ? "default" : "outline"} size="sm" onClick={() => setDate(daysAgo(1))}>
            {t("form.yesterday")}
          </Button>
        </div>
      </div>

      {date > ctx.today() ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" data-testid="planned-hint">
          {t("form.plannedHint")}
        </p>
      ) : null}

      <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      {family ? <SelectField label={t("form.paidBy")} value={paidBy} onValueChange={setPaidBy} options={members.map((m) => ({ value: m.userId, label: m.displayName || m.email }))} /> : null}

      <ErrorAlert error={act.error} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {another ? (
          <Button type="button" variant="outline" busy={act.busy} onClick={() => void save(undefined, true)} data-testid="save-another">
            {t("form.saveAnother")}
          </Button>
        ) : null}
        <Button type="submit" busy={act.busy} data-testid="save">
          {t("form.save")}
        </Button>
      </div>
    </form>
  );
}
