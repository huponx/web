import { ActionLabel, Actions, Badge, Button, Card, CardContent, CardHeader, CardTitle, Collapse, ErrorAlert, MoneyField, PageTitle, ResponsiveDialog, SelectField, SwitchRow, TextField, ToggleGroup, ToggleGroupItem, tone, useAction, ROW_ACTION, PerCurrency } from "@huponx/ui-kit";
import { ArchiveRestore, Lock, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AccessGrants, grantList } from "../components/AccessGrants";
import type { GrantLevel } from "../components/AccessGrants";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Account, AccountType, Visibility } from "../finance";

const TYPES: AccountType[] = ["cash", "bank", "ewallet", "savings", "other", "credit_card"];

/** The form of a new account: type, currency, the opening balance (a card: the amount owed) and who may use it. */
function AccountDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, currency, family, manager, members, userId } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("cash");
  const [cur, setCur] = useState(currency);
  const [opening, setOpening] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [overview, setOverview] = useState(false);
  const [levels, setLevels] = useState<Record<string, GrantLevel>>({});
  const [key] = useState(newKey);
  const card = type === "credit_card";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await act.run(() => api.createAccount({ key, name: name.trim(), type, currency: cur, opening: opening ?? 0, creditLimit: card ? (limit ?? 0) : 0, visibility, includeInOverview: overview, grants: grantList(levels) }));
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
        <ErrorAlert error={act.error} />
        <TextField label={t("accounts.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        <SelectField label={t("accounts.type")} value={type} onValueChange={(v) => setType(v as AccountType)} options={TYPES.map((x) => ({ value: x, label: t(`accounts.types.${x}`) }))} />
        <SelectField label={t("accounts.currency")} value={cur} onValueChange={setCur} options={["VND", "USD", "EUR", "JPY", "GBP", "SGD", "AUD"].map((c) => ({ value: c, label: c }))} />
        <MoneyField label={card ? t("accounts.owedNow") : t("accounts.opening")} value={opening} onValueChange={setOpening} currency={cur} shorthand locale={i18n.resolvedLanguage} hint={card ? t("accounts.owedHint") : undefined} />
        {card ? <MoneyField label={t("accounts.limit")} value={limit} onValueChange={setLimit} currency={cur} shorthand locale={i18n.resolvedLanguage} hint={t("accounts.limitHint")} /> : null}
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
          <Button type="submit" busy={act.busy} disabled={name.trim() === ""}>
            {t("common.create")}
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
          <Link key={a.id} to={`/w/${workspace.id}/accounts/${a.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-3 py-3 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50" data-testid="account-row">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2 truncate text-sm font-medium">
                {a.name}
                {a.visibility !== "shared" && workspace.kind === "family" ? (
                  <Badge className="gap-1">
                    <Lock className="size-3" aria-hidden="true" />
                    {t(`accounts.${a.visibility}`)}
                  </Badge>
                ) : null}
              </span>
              <span className="text-xs text-muted-foreground">
                {t(`accounts.types.${a.type}`)} · {a.currency}
                {a.type === "credit_card" && a.creditLimit > 0 ? ` · ${t("accounts.available", { amount: money(Math.max(0, a.creditLimit - a.balance), a.currency) })}` : ""}
              </span>
              {a.allocated > 0 ? (
                <span className="text-xs text-muted-foreground" data-testid="account-allocated">
                  {t("accounts.allocatedToGoals", { amount: money(a.allocated, a.currency) })} · {t("accounts.freeBalance", { amount: money(a.available, a.currency) })}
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
      <PageTitle description={t("accounts.hint")}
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
