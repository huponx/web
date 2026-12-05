import { methodOfAccount, METHODS } from "../lib/paymentMethod";
import { ApiError } from "@huponx/auth-client";
import { Actions, Alert, Button, DatePicker, ErrorAlert, MoneyField, newKey, ResponsiveDialog, SelectField, TextField, useAction, useToast } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Bill } from "../billApi";
import { useBill } from "../context";
import { previewPayment } from "../lib/discount";
import { discountOfDraft, DiscountField, draftInvalid, noDiscount } from "./DiscountField";
import type { DiscountDraft } from "./DiscountField";
import { Preview } from "./Preview";

/** The account select has no empty value: this one stands for "not linked to Finance". */
const NOT_LINKED = "none";

/** Records a payment of a bill: the Finance account (or none), the day, a discount with its preview of cash, discount and what is left. */
export function PaymentDialog({ bill, onClose, onDone }: { bill: Bill; onClose: () => void; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, today, money } = useBill();
  const toast = useToast();
  const act = useAction();
  const max = today();
  const [typed, setTyped] = useState<number | null>();
  const [discount, setDiscount] = useState<DiscountDraft>(noDiscount);
  const [paidOn, setPaidOn] = useState(max);
  // the account the bill asks to be paid from (set by the connection that imported it), when this person can still pay from it
  const preferred = accounts.find((a) => a.id === bill.defaultAccountId && a.currency === bill.currency && !a.archived && a.canWrite);
  const [method, setMethod] = useState<string>(() => methodOfAccount(preferred?.type));
  // once the person picks a method it stays, whatever account is chosen after
  const [methodChosen, setMethodChosen] = useState(false);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [accountId, setAccountId] = useState(preferred?.id ?? NOT_LINKED);
  const [key, setKey] = useState(newKey);
  const d = discountOfDraft(discount);
  const cut = previewPayment(bill.remaining, 0, d).discount;
  // until the person types an amount it is what is left after the discount
  const amount = typed === undefined ? Math.max(0, bill.remaining - cut) : typed;
  const preview = previewPayment(bill.remaining, amount ?? 0, d);
  const options = [{ value: NOT_LINKED, label: t("payment.notLinked") }, ...accounts.filter((a) => a.currency === bill.currency && !a.archived && a.canWrite).map((a) => ({ value: a.id, label: a.name }))];
  const invalid = !amount || !!preview.problem || draftInvalid(discount) || !paidOn;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid || !amount) return;
    const r = await act.run(async () => {
      try {
        return await api.recordPayment(bill.id, key, { amount, paidOn, method, reference, accountId: accountId === NOT_LINKED ? "" : accountId, discount: d, note });
      } catch (err) {
        // a definite refusal (4xx) is replayed for the same key: the next attempt is a new payment. A timeout or a 5xx keeps the key so the retry finishes the same one.
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) setKey(newKey());
        throw err;
      }
    });
    if (r) {
      // a payment that Finance has not answered yet stays in flight: the bill shows it, and the same key finishes it
      toast.show(r.operation.status === "COMPLETED" ? t("payment.saved") : t("payment.inFlight"));
      onDone();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("payment.title")} description={t("payment.hint", { name: bill.name, remaining: money(bill.remaining, bill.currency) })}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField label={t("payment.amount")} value={amount} onValueChange={setTyped} currency={bill.currency} shorthand locale={i18n.resolvedLanguage} invalidMessage={t("common.invalidAmount")} hint={t("payment.amountHint")} />
        <DiscountField value={discount} onChange={setDiscount} currency={bill.currency} locale={i18n.resolvedLanguage} />
        <Preview
          rows={[
            { label: t("payment.previewCash"), value: money(preview.cash, bill.currency) },
            { label: t("payment.previewDiscount"), value: money(preview.discount, bill.currency) },
            { label: t("payment.previewRemaining"), value: money(Math.max(0, preview.remainingAfter), bill.currency), strong: true },
          ]}
          problem={amount ? preview.problem : undefined}
        />
        <SelectField
          label={t("payment.account")}
          hint={t("payment.accountHint")}
          value={accountId}
          onValueChange={(id) => {
            setAccountId(id);
            if (!methodChosen) setMethod(methodOfAccount(accounts.find((a) => a.id === id)?.type));
          }}
          options={options}
        />
        {accountId === NOT_LINKED ? (
          <Alert variant="warning" data-testid="not-linked-warning">
            {t("payment.notLinkedWarning")}
          </Alert>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("payment.paidOn")}</span>
            <DatePicker value={paidOn} onChange={(v) => setPaidOn(v || max)} max={max} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("payment.paidOn")} />
          </div>
          <SelectField
            label={t("payment.method")}
            value={method}
            onValueChange={(m) => {
              setMethod(m);
              setMethodChosen(true);
            }}
            options={METHODS.map((m) => ({ value: m, label: t(`method.${m}`) }))}
          />
        </div>
        <TextField label={t("payment.reference")} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} />
        <TextField label={t("payment.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {t("payment.submit")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
