import {
  ActionLabel,
  Actions,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Collapse,
  DatePicker,
  ErrorAlert,
  MoneyField,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  SwitchRow,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  tone,
  useAction,
  ROW_ACTION,
  PerCurrency,
} from "@huponx/ui-kit";
import { ArchiveRestore, Lock, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AccessGrants, grantList } from "../components/AccessGrants";
import { emptyExisting, ExistingPlanRows, nextDueOn, existingRemaining, existingValid } from "../components/InstallmentParts";
import type { ExistingPlan } from "../components/InstallmentParts";
import { dueDayOf, dueValid, emptyPaymentDue, PaymentDueFields, statementDayOf, statementOffsetOf } from "../components/PaymentDueFields";
import type { PaymentDue } from "../components/PaymentDueFields";
import type { GrantLevel } from "../components/AccessGrants";
import { useFinanceContext } from "../context";
import { ACCOUNT_TYPES, newKey } from "../finance";
import type { Account, AccountType, Visibility } from "../finance";

/** The form of a new account: type, currency, the opening balance (a card: the amount owed) and who may use it. */
function AccountDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, currency, family, manager, members, userId, today, money } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("cash");
  const [cur, setCur] = useState(currency);
  const [opening, setOpening] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [due, setDue] = useState<PaymentDue>(emptyPaymentDue);
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [overview, setOverview] = useState(false);
  const [levels, setLevels] = useState<Record<string, GrantLevel>>({});
  const [existing, setExisting] = useState(false);
  const [openedOn, setOpenedOn] = useState(today());
  const [plans, setPlans] = useState<ExistingPlan[]>([]);
  const [key] = useState(newKey);
  const card = type === "credit_card";
  // the plans of an existing card are what the card still owes in installments: together they cannot be more than it owes
  const used = existing && card ? plans : [];
  const planned = used.reduce((s, p) => s + existingRemaining(p), 0);
  const tooMuch = planned > (opening ?? 0);
  const future = existing && openedOn > today();
  const plansOk = used.every(existingValid) && !tooMuch;
  // the account is created before its plans: when a plan fails the account exists, and the user must be told so
  const [partial, setPartial] = useState<{ name: string; plan: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!plansOk || future || (card && !dueValid(due))) return;
    // a retry after a failed plan finds the account again by its key, and each plan by its own
    const r = await act.run(async () => {
      const acc = await api.createAccount({
        key,
        name: name.trim(),
        type,
        currency: cur,
        opening: existing ? (opening ?? 0) : 0,
        openedOn: existing ? openedOn : undefined,
        creditLimit: card ? (limit ?? 0) : 0,
        paymentDueDay: card ? dueDayOf(due) : 0,
        paymentDueNextBusinessDay: card && due.nextBusinessDay,
        statementDay: card ? statementDayOf(due) : 0,
        statementOffsetDays: card ? statementOffsetOf(due) : 0,
        visibility,
        includeInOverview: overview,
        grants: grantList(levels),
      });
      for (const p of used) {
        try {
          await api.createInstallmentPlan({
            key: p.key,
            accountId: acc.id,
            planType: p.planType,
            collection: p.planType === "merchant" ? p.collection : undefined,
            chargeAccountId: p.planType === "merchant" && p.collection === "monthly_charges" ? acc.id : undefined,
            name: p.name.trim(),
            principal: p.original ?? 0,
            count: Number(p.count),
            firstDueOn: p.nextDue,
            nextBusinessDay: p.nextBusinessDay,
            imported: true,
            paidCount: Number(p.paid),
            remainingPrincipal: existingRemaining(p),
          });
        } catch (err) {
          setPartial({ name: acc.name, plan: p.name.trim() });
          reload(); // the account is there: the list behind the dialog shows it
          throw err;
        }
      }
      setPartial(null);
      return acc;
    });
    if (r) {
      reload();
      onClose();
    }
  }
  const vis: { value: Visibility; label: string; hint: string }[] = [
    { value: "private", label: t("accounts.private"), hint: t("accounts.privateHint") },
    { value: "restricted", label: t("accounts.restricted"), hint: t("accounts.restrictedHint") },
    ...(manager ? [{ value: "shared" as Visibility, label: t("accounts.shared"), hint: t("accounts.sharedHint") }] : []),
  ];
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("accounts.new")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {partial ? (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium" data-testid="partial-created">
            {t("accounts.partialCreated", partial)}
          </p>
        ) : null}
        <ErrorAlert error={act.error} />
        <TextField label={t("accounts.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        <SelectField label={t("accounts.type")} value={type} onValueChange={(v) => setType(v as AccountType)} options={ACCOUNT_TYPES.map((x) => ({ value: x, label: t(`accounts.types.${x}`) }))} />
        <SelectField label={t("accounts.currency")} value={cur} onValueChange={setCur} options={["VND", "USD", "EUR", "JPY", "GBP", "SGD", "AUD"].map((c) => ({ value: c, label: c }))} />
        <ToggleGroup type="single" value={existing ? "existing" : "new"} onValueChange={(v) => v && setExisting(v === "existing")} aria-label={t("accounts.origin")} className="self-start">
          <ToggleGroupItem value="new" className="h-8 w-auto px-3 text-sm">
            {t("accounts.originNew")}
          </ToggleGroupItem>
          <ToggleGroupItem value="existing" className="h-8 w-auto px-3 text-sm">
            {t("accounts.originExisting")}
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{existing ? t("accounts.originExistingHint") : t("accounts.originNewHint")}</p>
        {existing ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("accounts.startDate")}</span>
              <DatePicker value={openedOn} onChange={(v) => setOpenedOn(v || openedOn)} max={today()} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("accounts.startDate")} />
              {future ? (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {t("accounts.startDateFuture")}
                </p>
              ) : null}
            </div>
            <MoneyField
              label={card ? t("accounts.owedNow") : t("accounts.currentBalance")}
              value={opening}
              onValueChange={setOpening}
              currency={cur}
              shorthand
              locale={i18n.resolvedLanguage}
              hint={card ? t("accounts.owedHint") : t("accounts.currentBalanceHint")}
            />
          </>
        ) : null}
        {existing && card ? (
          <>
            <ExistingPlanRows rows={plans} onChange={setPlans} currency={cur} firstDue={dueDayOf(due) >= 1 && dueValid(due) ? nextDueOn(today(), dueDayOf(due)) : emptyExisting(today()).nextDue} />
            {plans.length > 0 ? (
              <p role="status" className={tooMuch ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"} data-testid="existing-check">
                {tooMuch ? t("installments.existingTooMuch", { planned: money(planned, cur), owed: money(opening ?? 0, cur) }) : t("installments.existingSum", { planned: money(planned, cur), owed: money(opening ?? 0, cur) })}
              </p>
            ) : null}
          </>
        ) : null}
        {card ? <MoneyField label={t("accounts.limit")} value={limit} onValueChange={setLimit} currency={cur} shorthand locale={i18n.resolvedLanguage} hint={t("accounts.limitHint")} /> : null}
        {card ? <PaymentDueFields value={due} onChange={setDue} /> : null}
        {family ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("accounts.whoUses")}</span>
            <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("accounts.whoUses")} className="self-start">
              {vis.map((v) => (
                <ToggleGroupItem key={v.value} value={v.value} className="h-8 w-auto px-3 text-sm">
                  {v.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">{vis.find((v) => v.value === visibility)?.hint}</p>
            {visibility !== "shared" ? <SwitchRow label={t("accounts.includeOverview")} hint={t("accounts.includeOverviewHint")} checked={overview} onChange={setOverview} /> : null}
            {visibility === "restricted" ? <AccessGrants members={members.filter((m) => m.userId !== userId)} levels={levels} onChange={setLevels} /> : null}
          </div>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={name.trim() === "" || !plansOk || future || (card && !dueValid(due))}>
            {partial ? t("accounts.retryPlans") : t("common.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function Group({ title, accounts, owed }: { title: string; accounts: Account[]; owed?: boolean }) {
  const { t } = useTranslation();
  const { workspace, money, balanceLabel } = useFinanceContext();
  const totals = new Map<string, number>();
  // the total of the cards is what is owed: a card with a credit balance adds nothing (it is shown on its own row)
  for (const a of accounts) totals.set(a.currency, (totals.get(a.currency) ?? 0) + (owed ? Math.max(0, a.balance) : a.balance));
  if (accounts.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          <span>{title}</span>
          <PerCurrency list={[...totals].map(([currency, amount]) => ({ currency, amount }))} className="text-sm font-medium" />
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {accounts.map((a) => (
          <Link
            key={a.id}
            to={`/w/${workspace.id}/accounts/${a.id}`}
            className="-mx-2 flex items-center gap-3 rounded-lg px-3 py-3 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            data-testid="account-row"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2 truncate text-sm font-medium">
                {a.name}
                {a.visibility !== "shared" && workspace.kind === "family" ? (
                  <Badge className="gap-1">
                    <Lock className="size-3.5" aria-hidden="true" />
                    {t(`accounts.${a.visibility}`)}
                  </Badge>
                ) : null}
              </span>
              <span className="flex flex-col text-xs text-muted-foreground">
                <span>
                  {t(`accounts.types.${a.type}`)} · {a.currency}
                </span>
                {a.type === "credit_card" && a.creditLimit > 0 ? <span>{t("accounts.available", { amount: money(Math.max(0, a.creditLimit - a.balance), a.currency) })}</span> : null}
              </span>
              {a.allocated > 0 ? (
                <span className="flex flex-col text-xs text-muted-foreground" data-testid="account-allocated">
                  <span>{t("accounts.allocatedToGoals", { amount: money(a.allocated, a.currency) })}</span>
                  <span>{t("accounts.freeBalance", { amount: money(a.available, a.currency) })}</span>
                </span>
              ) : null}
            </div>
            <span className="text-sm font-medium tabular-nums">{balanceLabel(a)}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}

/** The money sources: cash, bank, wallets, savings (assets) and credit cards (liabilities), kept apart. */
export function Accounts() {
  const { t } = useTranslation();
  const { accounts, canWrite, api, reload } = useFinanceContext();
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const act = useAction();
  const live = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  return (
    <>
      <PageTitle
        description={t("accounts.hint")}
        actions={
          <>
            {canWrite ? (
              <Button onClick={() => setCreating(true)} data-testid="new-account">
                <Plus aria-hidden="true" />
                {t("accounts.new")}
              </Button>
            ) : null}
          </>
        }
      >
        {t("nav.accounts")}
      </PageTitle>
      {creating ? <AccountDialog onClose={() => setCreating(false)} /> : null}
      <ErrorAlert error={act.error} />
      {live.length === 0 ? <p className="text-sm text-muted-foreground">{t("accounts.empty")}</p> : null}
      <Group title={t("accounts.assets")} accounts={live.filter((a) => !a.liability)} />
      <Group title={t("accounts.liabilities")} accounts={live.filter((a) => a.liability)} owed />
      {archived.length > 0 ? (
        <section className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" className="self-start" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
            {t("accounts.archived", { count: archived.length })}
          </Button>
          <Collapse>
            {showArchived ? (
              <ul className="divide-y rounded-lg border px-4">
                {archived.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="truncate text-muted-foreground">{a.name}</span>
                    {a.canManage ? (
                      <Button variant="ghost" size="sm" className={`${ROW_ACTION} ${tone.revert}`} onClick={() => void act.run(() => api.restoreAccount(a.id)).then((r) => r && reload())}>
                        <ActionLabel icon={ArchiveRestore}>{t("common.restore")}</ActionLabel>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </Collapse>
        </section>
      ) : null}
    </>
  );
}
