import { Actions, Amount, Button, Checkbox, DatePicker, ErrorAlert, Label, MoneyField, newKey, ResponsiveDialog, SelectField, TextAreaField, TextField, ToggleGroup, ToggleGroupItem, useAction, useLoad, useToast } from "@huponx/ui-kit";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Direction, Template, TemplatePatch, Unit, Visibility } from "../billApi";
import { useBill } from "../context";
import { monthName, MAX_EVERY, partsOf, PRESETS, presetOf, ruleOf, unitOf, UNITS, weekdayName } from "../lib/recurrence";
import type { Preset } from "../lib/recurrence";
import { useDebounced } from "../lib/useDebounced";
import { CategoryField } from "./CategoryField";
import { discountOfDraft, DiscountField, draftInvalid, draftOf } from "./DiscountField";
import type { DiscountDraft } from "./DiscountField";
import { draftsInvalid, draftsOf, draftTotal, inputsOf } from "../lib/items";
import type { ItemDraft } from "../lib/items";
import { ItemsField } from "./ItemsField";
import { MemberSelect } from "./MemberSelect";

const NOT_SET = "none";

/** The periods an update of the template would re-price, and the ones it would leave alone, with the reason. */
function Reprice({ patch, template }: { patch: TemplatePatch; template: Template }) {
  const { t } = useTranslation();
  const { api, money, lang } = useBill();
  const key = useDebounced(JSON.stringify(patch), 400);
  const r = useLoad(() => api.updateTemplate(template.id, template.version, newKey(), { ...patch, preview: true }), [api, template.id, template.version, key]);
  const day = (v: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(`${v}T00:00:00`));
  if (r.loading) return <p className="text-xs text-muted-foreground">{t("template.previewLoading")}</p>;
  if (!r.data) return <ErrorAlert error={r.error} />;
  const applied = r.data.reprice.filter((x) => x.applied);
  const skipped = r.data.reprice.filter((x) => !x.applied);
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="reprice-preview">
      <ErrorAlert error={r.error} />
      <span className="font-medium">{t("template.willChange", { count: applied.length })}</span>
      {applied.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs">
          {applied.map((x) => (
            <li key={x.billId} className="flex justify-between gap-3">
              <span>{day(x.periodOn)}</span>
              <span className="tabular-nums">{t("template.oldToNew", { from: money(x.oldAmount, template.currency), to: money(x.newAmount, template.currency) })}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {skipped.length > 0 ? (
        <>
          <span className="font-medium">{t("template.willSkip", { count: skipped.length })}</span>
          <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
            {skipped.map((x) => (
              <li key={x.billId} className="flex justify-between gap-3">
                <span>{day(x.periodOn)}</span>
                <span>{t(`template.skipped.${x.skippedReason || "not_active"}`)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {r.data.cancelledFuture > 0 ? <span className="text-xs">{t("template.willCancel", { count: r.data.cancelledFuture })}</span> : null}
    </div>
  );
}

/** A recurring template: what is owed, how often, a default discount; on edit, whether the periods already made follow it. */
export function TemplateForm({ template, onClose, onDone }: { template?: Template; onClose: () => void; onDone: (t: Template) => void }) {
  const { t, i18n } = useTranslation();
  const { api, currency: defaultCurrency, currencies, accounts, userId, family, today } = useBill();
  const lang = i18n.resolvedLanguage ?? "en";
  const toast = useToast();
  const act = useAction();
  const reprId = useId();
  const regenId = useId();
  const [key] = useState(newKey);
  const first = template?.startOn || today();
  const rec = template?.recurrence;
  const [direction, setDirection] = useState<Direction>(template?.direction ?? "payable");
  const [name, setName] = useState(template?.name ?? "");
  const [counterparty, setCounterparty] = useState(template?.counterparty ?? "");
  const [categoryId, setCategoryId] = useState(template?.financeCategoryId ?? "");
  const [amount, setAmount] = useState<number | null>(template?.amount ?? null);
  const [items, setItems] = useState<ItemDraft[]>(() => draftsOf(template?.items ?? [], newKey));
  const [currency, setCurrency] = useState(template?.currency ?? defaultCurrency);
  const [discount, setDiscount] = useState<DiscountDraft>(draftOf(template?.defaultDiscount));
  const [preset, setPreset] = useState<Preset>(rec ? presetOf(rec) : "monthly");
  const [customUnit, setCustomUnit] = useState<Unit>(rec?.unit ?? "month");
  const [every, setEvery] = useState(String(rec?.every ?? 2));
  const initial = partsOf(first);
  const [dayOfWeek, setDayOfWeek] = useState(rec?.unit === "week" ? rec.dayOfWeek : initial.dayOfWeek);
  const [dayOfMonth, setDayOfMonth] = useState(rec?.dayOfMonth || initial.dayOfMonth);
  const [month, setMonth] = useState(rec?.month || initial.month);
  const [startOn, setStartOn] = useState(first);
  const [endOn, setEndOn] = useState(template?.endOn ?? "");
  const [visibility, setVisibility] = useState<Visibility>(template?.visibility ?? "shared");
  const [assigneeId, setAssigneeId] = useState(template?.assigneeId ?? userId);
  const [accountId, setAccountId] = useState(template?.defaultAccountId || NOT_SET);
  const [note, setNote] = useState(template?.note ?? "");
  const [repriceOpen, setRepriceOpen] = useState(false);
  const [regenerate, setRegenerate] = useState(false);

  const { unit, every: step } = unitOf(preset, { unit: customUnit, every: Number(every) || 0 });
  const rule = ruleOf(unit, step, { dayOfWeek, dayOfMonth, month });
  const ruleChanged = !!rec && JSON.stringify(rule) !== JSON.stringify(ruleOf(rec.unit, rec.every, rec));
  const defaultDiscount = discountOfDraft(discount);
  const badEvery = preset === "custom" && (!Number.isInteger(step) || step < 1 || step > MAX_EVERY[unit]);
  const hasItems = items.length > 0;
  // with items the amount is their total (and the discount is of that total)
  const total = hasItems ? draftTotal(items) : (amount ?? 0);
  const invalid = !name.trim() || !total || (hasItems && draftsInvalid(items)) || !startOn || draftInvalid(discount) || badEvery || (!!endOn && !!startOn && endOn < startOn);
  const accountOptions = [{ value: NOT_SET, label: t("template.noAccount") }, ...accounts.filter((a) => a.currency === currency && !a.archived && a.canWrite).map((a) => ({ value: a.id, label: a.name }))];
  const patch: TemplatePatch | undefined = template
    ? {
        name: name.trim(),
        note,
        financeCategoryId: categoryId,
        counterparty: counterparty.trim(),
        assigneeId: visibility === "personal" ? template.ownerId : assigneeId,
        defaultAccountId: accountId === NOT_SET ? "" : accountId,
        amount: total,
        items: hasItems || (template.items.length ?? 0) > 0 ? inputsOf(items) : undefined,
        defaultDiscount,
        endOn,
        recurrence: ruleChanged ? rule : undefined,
        repriceOpenInstances: repriceOpen,
        regenerateFuture: regenerate && ruleChanged,
        preview: false,
      }
    : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid || !total) return;
    const r = await act.run(() =>
      template && patch
        ? api.updateTemplate(template.id, template.version, key, patch).then((u) => {
            toast.show(repriceOpen ? t("template.updatedWithPeriods", { count: u.reprice.filter((x) => x.applied).length }) : t("template.updated"));
            return u.template;
          })
        : api
            .createTemplate(key, {
              direction,
              name: name.trim(),
              note,
              financeCategoryId: categoryId,
              counterparty: counterparty.trim(),
              visibility,
              assigneeId: visibility === "personal" ? userId : assigneeId,
              defaultAccountId: accountId === NOT_SET ? "" : accountId,
              currency,
              amount: total,
              items: hasItems ? inputsOf(items) : undefined,
              defaultDiscount,
              recurrence: rule,
              startOn,
              endOn,
            })
            .then((created) => {
              toast.show(t("template.created"));
              return created;
            }),
    );
    if (r) {
      onDone(r);
      onClose();
    }
  }
  const sel = (n: number, label: (i: number) => string, from = 0) => Array.from({ length: n }, (_, i) => ({ value: String(i + from), label: label(i + from) }));
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={template ? t("template.editTitle") : t("template.newTitle")} description={t("form.loanHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {template ? null : (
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
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          {hasItems ? (
            <div className="flex flex-col gap-1" data-testid="amount-total">
              <span className="text-sm font-medium">{t("template.amount")}</span>
              <Amount minor={total} currency={currency} className="text-lg font-semibold tabular-nums" />
            </div>
          ) : (
            <MoneyField label={t("template.amount")} value={amount} onValueChange={setAmount} currency={currency} shorthand locale={lang} invalidMessage={t("common.invalidAmount")} required />
          )}
          {!template && currencies.length > 1 ? <SelectField label={t("form.currency")} value={currency} onValueChange={setCurrency} options={currencies.map((c) => ({ value: c, label: c }))} /> : null}
        </div>
        <ItemsField value={items} onChange={setItems} direction={direction} currency={currency} locale={lang} />
        {hasItems ? <p className="-mt-2 text-xs text-muted-foreground">{t("items.templateHint")}</p> : null}
        <DiscountField value={discount} onChange={setDiscount} currency={currency} locale={lang} />
        <p className="-mt-2 text-xs text-muted-foreground">{t("template.discountHint")}</p>

        <SelectField label={t("recurrence.title")} value={preset} onValueChange={(v) => setPreset(v as Preset)} options={PRESETS.map((p) => ({ value: p, label: t(`recurrence.preset.${p}`) }))} />
        {preset === "custom" ? (
          <div className="grid grid-cols-2 gap-3">
            <TextField label={t("recurrence.every")} inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value.replace(/\D/g, ""))} error={badEvery ? t("recurrence.everyRange", { max: MAX_EVERY[unit] }) : undefined} />
            <SelectField label={t("recurrence.unit")} value={customUnit} onValueChange={(v) => setCustomUnit(v as Unit)} options={UNITS.map((u) => ({ value: u, label: t(`recurrence.units.${u}`) }))} />
          </div>
        ) : null}
        {unit === "week" ? <SelectField label={t("recurrence.weekday")} value={String(dayOfWeek)} onValueChange={(v) => setDayOfWeek(Number(v))} options={sel(7, (i) => weekdayName(i, lang))} /> : null}
        {unit === "year" ? <SelectField label={t("recurrence.month")} value={String(month)} onValueChange={(v) => setMonth(Number(v))} options={sel(12, (i) => monthName(i, lang), 1)} /> : null}
        {unit === "month" || unit === "year" ? (
          <SelectField label={t("recurrence.dayOfMonth")} hint={t("recurrence.dayHint")} value={String(dayOfMonth)} onValueChange={(v) => setDayOfMonth(Number(v))} options={sel(31, (i) => (i === 31 ? t("recurrence.lastDayOption") : String(i)), 1)} />
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("template.startOn")}</span>
            <DatePicker value={startOn} onChange={(v) => setStartOn(v || startOn)} locale={lang} clearable={false} disabled={!!template} aria-label={t("template.startOn")} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("template.endOn")}</span>
            <DatePicker value={endOn} onChange={setEndOn} locale={lang} aria-label={t("template.endOn")} min={startOn} />
          </div>
        </div>
        {family && !template ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("form.visibility")}</span>
            <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("form.visibility")} className="w-full sm:w-fit">
              {(["shared", "personal"] as const).map((v) => (
                <ToggleGroupItem key={v} value={v} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
                  {t(`visibility.${v}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : null}
        {family && visibility === "shared" ? <MemberSelect label={t("form.assignee")} value={assigneeId} onChange={setAssigneeId} /> : null}
        <SelectField label={t("template.defaultAccount")} hint={t("template.defaultAccountHint")} value={accountId} onValueChange={setAccountId} options={accountOptions} />
        <TextAreaField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />

        {template ? (
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex items-start gap-2">
              <Checkbox id={reprId} checked={repriceOpen} onCheckedChange={(v) => setRepriceOpen(v === true)} className="mt-0.5" />
              <div className="flex flex-col gap-1">
                <Label htmlFor={reprId}>{t("template.applyOpen")}</Label>
                <p className="text-xs text-muted-foreground">{t("template.applyOpenHint")}</p>
              </div>
            </div>
            {ruleChanged ? (
              <div className="flex items-start gap-2">
                <Checkbox id={regenId} checked={regenerate} onCheckedChange={(v) => setRegenerate(v === true)} className="mt-0.5" />
                <div className="flex flex-col gap-1">
                  <Label htmlFor={regenId}>{t("template.regenerate")}</Label>
                  <p className="text-xs text-muted-foreground">{t("template.regenerateHint")}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t("template.newPeriodsOnly")}</p>
            )}
            {(repriceOpen || (regenerate && ruleChanged)) && patch && !invalid ? <Reprice patch={patch} template={template} /> : null}
          </div>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {template ? t("common.save") : t("template.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
