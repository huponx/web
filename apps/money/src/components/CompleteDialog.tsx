import { Actions, Button, DatePicker, ErrorAlert, MoneyField, ResponsiveDialog, SelectField, TextField, useAction } from "@huponx/ui-kit";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Transaction } from "../finance";

/** Confirms a planned transaction: what really happened (amount, account(s), day, note), then it is posted and moves the balances. */
export function CompleteDialog({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, accounts, today } = useFinanceContext();
  const act = useAction();
  const max = today();
  const transfer = tx.type === "transfer";
  const [amount, setAmount] = useState<number | null>(tx.amount);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [fromId, setFromId] = useState(tx.fromAccountId);
  const [toId, setToId] = useState(tx.toAccountId);
  // the day it really happened: today unless the planned day is already past
  const [date, setDate] = useState(max);
  const [note, setNote] = useState(tx.note);
  const [key] = useState(newKey);
  const options = accounts.filter((a) => a.currency === tx.currency && !a.archived && a.canWrite).map((a) => ({ value: a.id, label: a.name }));
  const keep = (id: string) => (id && !options.some((o) => o.value === id) ? [{ value: id, label: accounts.find((a) => a.id === id)?.name ?? id }] : []);
  const invalid = !amount || amount <= 0 || (transfer && (!fromId || !toId || fromId === toId)) || (!transfer && !accountId);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid || !amount) return;
    const r = await act.run(() =>
      api.completeTransaction(tx, transfer ? { key, fromAccountId: fromId, toAccountId: toId, amount, date, note } : { key, accountId, amount, date, note }),
    );
    if (r) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("transactions.completeTitle")} description={t("transactions.completeHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={tx.currency} shorthand locale={i18n.resolvedLanguage} />
        {transfer ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label={t("form.from")} value={fromId} onValueChange={setFromId} options={[...keep(fromId), ...options]} />
            <SelectField label={t("form.to")} value={toId} onValueChange={setToId} options={[...keep(toId), ...options]} />
          </div>
        ) : (
          <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={[...keep(accountId), ...options]} />
        )}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("transactions.completedOn")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || max)} max={max} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("transactions.completedOn")} />
        </div>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {t("transactions.complete")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
