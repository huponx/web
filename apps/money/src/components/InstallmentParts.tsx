import { Actions, Badge, Button, DatePicker, ErrorAlert, formatDate, MoneyField, ResponsiveDialog, SelectField, SwitchRow, TextField, ToggleGroup, ToggleGroupItem, useAction, useLoad } from "@huponx/ui-kit";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Account, CollectionMethod, FeeTreatment, InstallmentPeriod, PlanType } from "../finance";

export const FEE_TREATMENTS: FeeTreatment[] = ["charged_to_card", "paid_from_bank", "included_in_installment"];

/** The date n months after `date` (YYYY-MM-DD); a day the month does not have becomes its last day. */
export function addMonths(date: string, n: number): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = idx % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** The next date (today included) whose day of the month is `day` (1..31); a month without the day gives its last day. */
export function nextDueOn(today: string, day: number): string {
  const [y = 1970, m = 1] = today.split("-").map(Number);
  for (let n = 0; ; n++) {
    const first = addMonths(`${y}-${String(m).padStart(2, "0")}-01`, n);
    const [ny = 1970, nm = 1] = first.split("-").map(Number);
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    const d = `${first.slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}`;
    if (d >= today) return d;
  }
}

/** An equal split of the principal (and of the interest) over the periods; the last one takes the rounding. */
export function schedulePreview(principal: number, interest: number, count: number, firstDue: string) {
  if (!Number.isInteger(count) || count < 1 || !firstDue) return [];
  const p = Math.floor(principal / count);
  const i = Math.floor(interest / count);
  return Array.from({ length: count }, (_, k) => {
    const last = k === count - 1;
    return { seq: k + 1, dueOn: addMonths(firstDue, k), principal: last ? principal - p * (count - 1) : p, interest: last ? interest - i * (count - 1) : i };
  });
}

/** What is left of the principal after `paid` of `count` equal periods. */
export const remainingAfter = (principal: number, count: number, paid: number): number => (count >= 1 ? Math.max(0, principal - paid * Math.floor(principal / count)) : principal);

/** A period that is not paid or waived yet: it can still be paid. */
export const isOpen = (p: InstallmentPeriod): boolean => p.remaining > 0 && (p.status === "planned" || p.status === "charged" || p.status === "partially_paid");

export const periodVariant = (p: InstallmentPeriod) => (p.overdue ? "destructive" : p.status === "paid" ? "success" : p.status === "waived" || p.status === "cancelled" ? "outline" : p.status === "partially_paid" || p.due ? "warning" : "secondary");

/** The status of a period, and the derived Due / Overdue flag next to it. */
export function PeriodBadges({ p }: { p: InstallmentPeriod }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Badge variant={periodVariant(p)}>{t(`installments.status.${p.status}`)}</Badge>
      {p.overdue ? <Badge variant="destructive">{t("installments.status.overdue")}</Badge> : p.due ? <Badge variant="warning">{t("installments.status.due")}</Badge> : null}
      {p.historical ? <Badge variant="outline">{t("installments.historical")}</Badge> : null}
    </span>
  );
}

/** A plan that started before the app: one row of the account form, or the "Already started" part of the plan form. */
export interface ExistingPlan {
  key: string;
  name: string;
  planType: PlanType;
  collection: CollectionMethod;
  original: number | null;
  count: string;
  paid: string;
  remaining: number | null;
  nextDue: string;
  nextBusinessDay: boolean;
}
export const emptyExisting = (nextDue: string): ExistingPlan => ({ key: newKey(), name: "", planType: "bank_conversion", collection: "full_upfront", original: null, count: "6", paid: "0", remaining: null, nextDue, nextBusinessDay: false });
/** The principal still to pay: the typed one wins over the original minus the paid periods. */
export const existingRemaining = (r: ExistingPlan): number => (r.remaining ? r.remaining : remainingAfter(r.original ?? 0, Number(r.count), Number(r.paid)));
export const existingValid = (r: ExistingPlan): boolean => {
  const count = Number(r.count);
  const paid = Number(r.paid);
  return r.name.trim() !== "" && (r.original ?? 0) > 0 && Number.isInteger(count) && count >= 1 && Number.isInteger(paid) && paid >= 0 && paid < count && r.nextDue !== "" && existingRemaining(r) > 0;
};

/** The "existing plan" rows of the form of a card that was in use before the app. */
export function ExistingPlanRows({ rows, onChange, currency, firstDue }: { rows: ExistingPlan[]; onChange: (rows: ExistingPlan[]) => void; currency: string; firstDue: string }) {
  const { t, i18n } = useTranslation();
  const { money } = useFinanceContext();
  const lang = i18n.resolvedLanguage;
  const set = (i: number, patch: Partial<ExistingPlan>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-3" data-testid="existing-plans">
      <span className="text-sm font-medium">{t("installments.existingTitle")}</span>
      <p className="text-xs text-muted-foreground">{t("installments.existingHint")}</p>
      {rows.map((r, i) => (
        <fieldset key={r.key} className="flex flex-col gap-3 rounded-lg border p-3" data-testid="existing-plan">
          <legend className="px-1 text-xs text-muted-foreground">{t("installments.existingRow", { n: i + 1 })}</legend>
          <TextField label={t("installments.name")} value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={100} />
          <ToggleGroup type="single" value={r.planType} onValueChange={(v) => v && set(i, { planType: v as PlanType })} aria-label={t("installments.type")} className="self-start">
            <ToggleGroupItem value="bank_conversion" className="h-8 w-auto px-3 text-sm">
              {t("installments.planType.bank_conversion")}
            </ToggleGroupItem>
            <ToggleGroupItem value="merchant" className="h-8 w-auto px-3 text-sm">
              {t("installments.planType.merchant")}
            </ToggleGroupItem>
          </ToggleGroup>
          {r.planType === "merchant" ? (
            <SelectField
              label={t("installments.collection")}
              value={r.collection}
              onValueChange={(v) => set(i, { collection: v as CollectionMethod })}
              options={(["full_upfront", "monthly_charges"] as const).map((c) => ({ value: c, label: t(`installments.collectionMethod.${c}`) }))}
            />
          ) : null}
          <MoneyField label={t("installments.original")} value={r.original} onValueChange={(v) => set(i, { original: v })} currency={currency} shorthand locale={lang} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={t("installments.count")} type="number" min={1} value={r.count} onChange={(e) => set(i, { count: e.target.value })} />
            <TextField label={t("installments.paidCount")} type="number" min={0} value={r.paid} onChange={(e) => set(i, { paid: e.target.value })} />
          </div>
          <MoneyField
            label={t("installments.remainingOverride")}
            value={r.remaining}
            onValueChange={(v) => set(i, { remaining: v })}
            currency={currency}
            shorthand
            locale={lang}
            hint={t("installments.remainingHint", { amount: money(existingRemaining({ ...r, remaining: null }), currency) })}
          />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("installments.nextDue")}</span>
            <DatePicker value={r.nextDue || firstDue} onChange={(v) => set(i, { nextDue: v || firstDue })} locale={lang} clearable={false} aria-label={t("installments.nextDue")} />
          </div>
          <SwitchRow label={t("installments.nextBusinessDay")} hint={t("installments.nextBusinessDayHint")} checked={r.nextBusinessDay} onChange={(v) => set(i, { nextBusinessDay: v })} />
          <Button type="button" variant="ghost" size="sm" className="self-end" onClick={() => onChange(rows.filter((_, k) => k !== i))}>
            <Trash2 aria-hidden="true" />
            {t("installments.removeRow")}
          </Button>
        </fieldset>
      ))}
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => onChange([...rows, emptyExisting(firstDue)])} data-testid="add-existing-plan">
        <Plus aria-hidden="true" />
        {t("installments.addExisting")}
      </Button>
    </div>
  );
}

/** The form of a new plan of a card: what is converted or bought, the amounts, and the schedule it makes. A plan moves no money. */
export function CreatePlanDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, categories, categoryName, reload, today, money } = useFinanceContext();
  const act = useAction();
  const lang = i18n.resolvedLanguage;
  const expense = categories.filter((c) => c.kind === "expense" && !c.archived);
  const funding = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === account.currency);
  const chargeable = [account, ...funding.filter((a) => a.type !== "savings")];
  const [planType, setPlanType] = useState<PlanType>("bank_conversion");
  const [collection, setCollection] = useState<CollectionMethod>("full_upfront");
  const [chargeId, setChargeId] = useState(account.id);
  const [name, setName] = useState("");
  const [source, setSource] = useState<"link" | "create">("link");
  const [purchaseId, setPurchaseId] = useState("");
  const [purchaseCategory, setPurchaseCategory] = useState(expense[0]?.id ?? "");
  const [purchaseDate, setPurchaseDate] = useState(today());
  const [principal, setPrincipal] = useState<number | null>(null);
  const [interest, setInterest] = useState<number | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [treatment, setTreatment] = useState<FeeTreatment>("charged_to_card");
  const [feeAccountId, setFeeAccountId] = useState(funding[0]?.id ?? "");
  const [count, setCount] = useState("6");
  // the first period falls on the payment due day of the card when it has one
  const [first, setFirst] = useState(() => (account.paymentDueDay ? nextDueOn(today(), account.paymentDueDay) : addMonths(today(), 1)));
  const [started, setStarted] = useState(false);
  const [nextBD, setNextBD] = useState(false);
  const [paid, setPaid] = useState("0");
  const [remainingOverride, setRemainingOverride] = useState<number | null>(null);
  const [key] = useState(newKey);
  const monthly = planType === "merchant" && collection === "monthly_charges";
  const linking = !started && !monthly && (planType === "bank_conversion" || source === "link");
  const purchases = useLoad(() => (linking ? api.transactions({ accountId: account.id, type: "expense", status: "posted" }, "") : Promise.resolve(undefined)), [api, account.id, linking]);
  const posted = (purchases.data?.items ?? []).filter((x) => !x.voided);
  const n = Number(count);
  const k = started ? Number(paid) : 0;
  const total = principal ?? 0;
  // an imported plan schedules only what is left: the typed remaining principal wins over the equal split
  const left = started ? remainingOverride || remainingAfter(total, n, k) : total;
  const leftCount = n - k;
  const leftInterest = started && n > 0 ? Math.floor(((interest ?? 0) * leftCount) / n) : (interest ?? 0);
  const rows = schedulePreview(left, leftInterest, leftCount, first);
  const countOk = Number.isInteger(n) && n >= 1 && Number.isInteger(k) && k >= 0 && k < n;
  const purchaseOk = started || monthly || (planType === "bank_conversion" || source === "link" ? purchaseId !== "" : purchaseCategory !== "");
  const feeOk = !fee || treatment !== "paid_from_bank" || feeAccountId !== "";
  const valid = name.trim() !== "" && total > 0 && countOk && first !== "" && purchaseOk && feeOk && (!monthly || chargeId !== "") && left > 0;
  function pickPurchase(id: string) {
    setPurchaseId(id);
    const tx = posted.find((x) => x.id === id);
    if (tx) setPrincipal(tx.amount);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const r = await act.run(() =>
      api.createInstallmentPlan({
        key,
        accountId: account.id,
        planType,
        collection: planType === "merchant" ? collection : undefined,
        chargeAccountId: monthly ? chargeId : undefined,
        name: name.trim(),
        principal: total,
        interestTotal: interest ?? 0,
        fee: fee ?? 0,
        feeTreatment: treatment,
        feeAccountId: fee && treatment === "paid_from_bank" ? feeAccountId : undefined,
        count: n,
        firstDueOn: first,
        nextBusinessDay: nextBD,
        originalTransactionId: linking ? purchaseId : undefined,
        createPurchase: !started && !monthly && planType === "merchant" && source === "create" ? { categoryId: purchaseCategory, date: purchaseDate } : undefined,
        imported: started,
        paidCount: k,
        remainingPrincipal: started ? left : undefined,
      }),
    );
    if (r) {
      reload();
      onClose();
    }
  }
  const half = (a: { id: string; name: string }[], v: string, set: (v: string) => void, label: string) => <SelectField label={label} value={v} onValueChange={set} options={a.map((x) => ({ value: x.id, label: x.name }))} />;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("installments.new")} description={t("installments.newHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" data-testid="plan-form">
        <ErrorAlert error={act.error} />
        <TextField label={t("installments.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        <ToggleGroup type="single" value={planType} onValueChange={(v) => v && setPlanType(v as PlanType)} aria-label={t("installments.type")} className="self-start">
          <ToggleGroupItem value="bank_conversion" className="h-8 w-auto px-3 text-sm">
            {t("installments.planType.bank_conversion")}
          </ToggleGroupItem>
          <ToggleGroupItem value="merchant" className="h-8 w-auto px-3 text-sm">
            {t("installments.planType.merchant")}
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{t(`installments.planTypeHint.${planType}`)}</p>
        {planType === "merchant" ? (
          <>
            <SelectField
              label={t("installments.collection")}
              value={collection}
              onValueChange={(v) => setCollection(v as CollectionMethod)}
              options={(["full_upfront", "monthly_charges"] as const).map((c) => ({ value: c, label: t(`installments.collectionMethod.${c}`) }))}
            />
            <p className="text-xs text-muted-foreground">{t(`installments.collectionHint.${collection}`)}</p>
          </>
        ) : null}
        {monthly ? <SelectField label={t("installments.chargeAccount")} value={chargeId} onValueChange={setChargeId} options={chargeable.map((a) => ({ value: a.id, label: `${a.name} · ${t(`accounts.types.${a.type}`)}` }))} /> : null}
        {!started && !monthly && planType === "merchant" ? (
          <ToggleGroup type="single" value={source} onValueChange={(v) => v && setSource(v as "link" | "create")} aria-label={t("installments.purchase")} className="self-start">
            <ToggleGroupItem value="link" className="h-8 w-auto px-3 text-sm">
              {t("installments.linkPurchase")}
            </ToggleGroupItem>
            <ToggleGroupItem value="create" className="h-8 w-auto px-3 text-sm">
              {t("installments.createPurchase")}
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null}
        {linking ? (
          <>
            <SelectField
              label={t("installments.purchase")}
              value={purchaseId}
              onValueChange={pickPurchase}
              hint={t("installments.pickPurchase")}
              options={posted.map((x) => ({ value: x.id, label: `${formatDate(x.occurredOn, lang)} · ${[x.splits[0] ? categoryName(x.splits[0].categoryId) : "", x.note].filter(Boolean).join(" — ")} · ${money(x.amount, x.currency)}` }))}
            />
            {purchases.data && posted.length === 0 ? <p className="text-xs text-muted-foreground">{t("installments.noPurchase")}</p> : null}
          </>
        ) : null}
        {!started && !monthly && planType === "merchant" && source === "create" ? (
          <>
            {half(expense, purchaseCategory, setPurchaseCategory, t("form.category"))}
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("installments.purchaseDate")}</span>
              <DatePicker value={purchaseDate} onChange={(v) => setPurchaseDate(v || purchaseDate)} max={today()} locale={lang} clearable={false} aria-label={t("installments.purchaseDate")} />
            </div>
          </>
        ) : null}
        <MoneyField label={t("installments.principal")} value={principal} onValueChange={setPrincipal} currency={account.currency} shorthand locale={lang} />
        <MoneyField label={t("installments.interestTotal")} value={interest} onValueChange={setInterest} currency={account.currency} shorthand locale={lang} />
        <MoneyField label={t("installments.fee")} value={fee} onValueChange={setFee} currency={account.currency} shorthand locale={lang} />
        {fee ? (
          <>
            <SelectField label={t("installments.feeTreatmentLabel")} value={treatment} onValueChange={(v) => setTreatment(v as FeeTreatment)} options={FEE_TREATMENTS.map((x) => ({ value: x, label: t(`installments.feeTreatment.${x}`) }))} />
            {treatment === "paid_from_bank" ? half(funding, feeAccountId, setFeeAccountId, t("installments.feeAccount")) : null}
          </>
        ) : null}
        <TextField label={t("installments.count")} type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{started ? t("installments.nextDue") : t("installments.firstDue")}</span>
          <DatePicker value={first} onChange={(v) => setFirst(v || first)} locale={lang} clearable={false} aria-label={started ? t("installments.nextDue") : t("installments.firstDue")} />
        </div>
        <SwitchRow label={t("installments.nextBusinessDay")} hint={t("installments.nextBusinessDayHint")} checked={nextBD} onChange={setNextBD} />
        <SwitchRow label={t("installments.started")} hint={t("installments.startedHint")} checked={started} onChange={setStarted} />
        {started ? (
          <>
            <TextField label={t("installments.paidCount")} type="number" min={0} value={paid} onChange={(e) => setPaid(e.target.value)} />
            <MoneyField
              label={t("installments.remainingOverride")}
              value={remainingOverride}
              onValueChange={setRemainingOverride}
              currency={account.currency}
              shorthand
              locale={lang}
              hint={t("installments.remainingHint", { amount: money(remainingAfter(total, n, k), account.currency) })}
            />
          </>
        ) : null}
        {rows.length > 0 && left > 0 ? (
          <div className="flex flex-col gap-1" data-testid="schedule-preview">
            <span className="text-sm font-medium">{t("installments.preview")}</span>
            <ul className="divide-y rounded-lg border px-3 text-sm">
              {rows.map((r) => (
                <li key={r.seq} className="flex items-center justify-between gap-2 py-1.5">
                  <span>{`${started ? k + r.seq : r.seq} · ${formatDate(r.dueOn, lang)}`}</span>
                  <span className="tabular-nums">{money(r.principal + r.interest, account.currency)}</span>
                </li>
              ))}
            </ul>
            {rows.length > 1 && left % rows.length !== 0 ? <p className="text-xs text-muted-foreground">{t("installments.rounding", { amount: money(rows[rows.length - 1]!.principal, account.currency) })}</p> : null}
          </div>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("common.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
