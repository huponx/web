import { Actions, Amount, Button, DatePicker, ErrorAlert, MoneyField, newKey, ResponsiveDialog, SelectField, TextAreaField, TextField, ToggleGroup, ToggleGroupItem, useAction, useToast } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Bill, Direction, Visibility } from "../billApi";
import { useBill } from "../context";
import { CategoryField } from "./CategoryField";
import { draftsInvalid, draftTotal, inputsOf } from "../lib/items";
import type { ItemDraft } from "../lib/items";
import { ItemsField } from "./ItemsField";
import { MemberSelect } from "./MemberSelect";

/** A new one-time bill, or the editable part of an existing one (name, note, category, counterparty, assignee, dates; never the amount: that is an adjustment). */
export function BillForm({ bill, initialDirection = "payable", onClose, onDone }: { bill?: Bill; initialDirection?: Direction; onClose: () => void; onDone: (b: Bill) => void }) {
  const { t, i18n } = useTranslation();
  const { api, currency: defaultCurrency, currencies, userId, family, today } = useBill();
  const toast = useToast();
  const act = useAction();
  const [key] = useState(newKey);
  const [direction, setDirection] = useState<Direction>(bill?.direction ?? initialDirection);
  const [name, setName] = useState(bill?.name ?? "");
  const [counterparty, setCounterparty] = useState(bill?.counterparty ?? "");
  const [categoryId, setCategoryId] = useState(bill?.financeCategoryId ?? "");
  const [amount, setAmount] = useState<number | null>(null);
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [currency, setCurrency] = useState(bill?.currency ?? defaultCurrency);
  const [issuedOn, setIssuedOn] = useState(bill?.issuedOn ?? "");
  const [dueOn, setDueOn] = useState(bill?.dueOn ?? today());
  const [visibility, setVisibility] = useState<Visibility>(bill?.visibility ?? "shared");
  const [assigneeId, setAssigneeId] = useState(bill?.assigneeId ?? userId);
  const [note, setNote] = useState(bill?.note ?? "");
  // only the owner changes who sees a bill; a personal bill is always the owner's own
  const mayChangeVisibility = !bill || bill.ownerId === userId;
  const hasItems = !bill && items.length > 0;
  const invalid = !name.trim() || !dueOn || (!bill && (hasItems ? draftsInvalid(items) : !amount));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid) return;
    const personal = visibility === "personal";
    const r = await act.run(() =>
      bill
        ? api.updateBill(bill.id, bill.version, key, {
            name: name.trim(),
            note,
            financeCategoryId: categoryId,
            counterparty: counterparty.trim(),
            assigneeId: personal ? bill.ownerId : assigneeId,
            issuedOn,
            dueOn,
            visibility: mayChangeVisibility && visibility !== bill.visibility ? visibility : undefined,
          })
        : api.createBill(key, {
            direction,
            name: name.trim(),
            note,
            financeCategoryId: categoryId,
            counterparty: counterparty.trim(),
            visibility,
            assigneeId: personal ? userId : assigneeId,
            currency,
            amount: hasItems ? draftTotal(items) : (amount ?? 0),
            items: hasItems ? inputsOf(items) : undefined,
            issuedOn,
            dueOn,
          }),
    );
    if (r) {
      toast.show(bill ? t("form.updated") : t("form.created"));
      onDone(r);
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={bill ? t("form.editTitle") : t("form.newTitle")} description={t("form.loanHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {bill ? null : (
          <ToggleGroup
            type="single"
            value={direction}
            onValueChange={(v) => {
              if (v) {
                setDirection(v as Direction);
                setCategoryId("");
                setItems((l) => l.map((d) => ({ ...d, categoryId: "" })));
              }
            }}
            aria-label={t("form.direction")}
            className="w-full sm:w-fit"
          >
            {(["payable", "receivable"] as const).map((d) => (
              <ToggleGroupItem key={d} value={d} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
                {t(`direction.${d}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        <TextField label={t("form.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoFocus />
        <TextField label={direction === "receivable" ? t("form.counterpartyReceivable") : t("form.counterpartyPayable")} value={counterparty} onChange={(e) => setCounterparty(e.target.value)} maxLength={120} />
        <CategoryField direction={direction} value={categoryId} onChange={setCategoryId} />
        {bill ? null : (
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            {hasItems ? (
              <div className="flex flex-col gap-1" data-testid="amount-total">
                <span className="text-sm font-medium">{t("form.amount")}</span>
                <Amount minor={draftTotal(items)} currency={currency} className="text-lg font-semibold tabular-nums" />
              </div>
            ) : (
              <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={currency} shorthand locale={i18n.resolvedLanguage} invalidMessage={t("common.invalidAmount")} required />
            )}
            {currencies.length > 1 ? <SelectField label={t("form.currency")} value={currency} onValueChange={setCurrency} options={currencies.map((c) => ({ value: c, label: c }))} /> : null}
          </div>
        )}
        {bill ? null : <ItemsField value={items} onChange={setItems} direction={direction} currency={currency} locale={i18n.resolvedLanguage} />}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("form.issuedOn")}</span>
            <DatePicker value={issuedOn} onChange={setIssuedOn} locale={i18n.resolvedLanguage} aria-label={t("form.issuedOn")} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("form.dueOn")}</span>
            <DatePicker value={dueOn} onChange={(v) => setDueOn(v || dueOn)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("form.dueOn")} />
          </div>
        </div>
        {mayChangeVisibility && family ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("form.visibility")}</span>
            <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("form.visibility")} className="w-full sm:w-fit">
              {(["shared", "personal"] as const).map((v) => (
                <ToggleGroupItem key={v} value={v} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
                  {t(`visibility.${v}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">{t(`visibility.${visibility}Hint`)}</p>
          </div>
        ) : null}
        {family && visibility === "shared" ? <MemberSelect label={t("form.assignee")} value={assigneeId} onChange={setAssigneeId} /> : null}
        <TextAreaField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {bill ? t("common.save") : t("form.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
