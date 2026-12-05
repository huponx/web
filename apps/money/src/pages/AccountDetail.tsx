import {
  formatDate,
  Actions,
  StatCard,
  StatGrid,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorAlert,
  LoadMore,
  Loading,
  MoneyField,
  MonthStepper,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  SwitchRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  tone,
  useAction,
  useConfirm,
  useLoad,
  usePaged,
  Amount,
  FitText,
} from "@huponx/ui-kit";
import { useWorkspace } from "@huponx/workspace-client";
import { Archive, ArrowRightLeft, Pencil, Scale, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AccessGrants, grantList } from "../components/AccessGrants";
import type { GrantLevel } from "../components/AccessGrants";
import { InstallmentsCard } from "../components/InstallmentsCard";
import { useFinanceContext } from "../context";
import { ACCOUNT_TYPES, newKey } from "../finance";
import type { Account, AccountType, Visibility } from "../finance";
import { dueDayOf, dueValid, PaymentDueFields, statementDayOf, statementOffsetOf } from "../components/PaymentDueFields";
import type { PaymentDue } from "../components/PaymentDueFields";

function AdjustDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, money } = useFinanceContext();
  const act = useAction();
  const [real, setReal] = useState<number | null>(account.balance);
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  const diff = (real ?? account.balance) - account.balance;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (real === null || diff === 0 || !reason.trim()) return;
    if (await act.run(() => api.adjust(account.id, key, real, reason.trim()))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("accounts.adjust")} description={t("accounts.adjustHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <MoneyField label={account.liability ? t("accounts.realOwed") : t("accounts.realBalance")} value={real} onValueChange={setReal} currency={account.currency} locale={i18n.resolvedLanguage} />
        <p className="text-sm text-muted-foreground" role="status">
          {t("accounts.difference", { amount: money(Math.abs(diff), account.currency), sign: diff >= 0 ? "+" : "−" })}
        </p>
        <TextField label={t("accounts.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={diff === 0 || !reason.trim()}>
            {t("accounts.adjust")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function EditDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState(account.name);
  const [limit, setLimit] = useState<number | null>(account.creditLimit);
  const [type, setType] = useState<AccountType>(account.type);
  const [due, setDue] = useState<PaymentDue>({
    day: account.paymentDueDay ? String(account.paymentDueDay) : "",
    nextBusinessDay: account.paymentDueNextBusinessDay,
    statementDay: account.statementDay ? String(account.statementDay) : "",
    statementOffset: account.statementOffsetDays ? String(account.statementOffsetDays) : "",
  });
  const card = type === "credit_card";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (
      await act.run(() =>
        api.updateAccount(
          account.id,
          account.version,
          name.trim(),
          limit ?? 0,
          type !== account.type ? type : undefined,
          card ? { day: dueDayOf(due), nextBusinessDay: due.nextBusinessDay, statementDay: statementDayOf(due), statementOffsetDays: statementOffsetOf(due) } : undefined,
        ),
      )
    ) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("accounts.edit")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextField label={t("accounts.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        <SelectField label={t("accounts.type")} value={type} onValueChange={(v) => setType(v as AccountType)} options={ACCOUNT_TYPES.map((x) => ({ value: x, label: t(`accounts.types.${x}`) }))} />
        {(type === "credit_card") !== (account.type === "credit_card") ? <p className="text-xs text-muted-foreground">{t("accounts.typeChangeHint")}</p> : null}
        {type === "credit_card" ? <MoneyField label={t("accounts.limit")} value={limit} onValueChange={setLimit} currency={account.currency} shorthand locale={i18n.resolvedLanguage} /> : null}
        {card ? <PaymentDueFields value={due} onChange={setDue} /> : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!name.trim() || (card && !dueValid(due))}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function AccessDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, reload, members, manager } = useFinanceContext();
  const act = useAction();
  const access = useLoad(() => api.accountAccess(account.id), [api, account.id]);
  const [visibility, setVisibility] = useState<Visibility>(account.visibility);
  const [overview, setOverview] = useState(account.includeInOverview);
  const [grants, setGrants] = useState<Record<string, GrantLevel>>();
  const current = grants ?? Object.fromEntries((access.data?.grants ?? []).map((g) => [g.userId, g.level]));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const list = grantList(current);
    if (await act.run(() => api.setAccess(account.id, account.version, visibility, overview, list))) {
      reload();
      onClose();
    }
  }
  const others = members.filter((m) => m.userId !== account.ownerUserId);
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("accounts.access")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error ?? access.error} />
        <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("accounts.whoUses")} className="self-start">
          {(["private", "restricted", ...(manager ? ["shared"] : [])] as Visibility[]).map((v) => (
            <ToggleGroupItem key={v} value={v} className="h-8 w-auto px-3 text-sm">
              {t(`accounts.${v}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{t(`accounts.${visibility}Hint`)}</p>
        {visibility !== "shared" ? (
          <>
            <SwitchRow label={t("accounts.includeOverview")} hint={t("accounts.includeOverviewHint")} checked={overview} onChange={setOverview} />
            {visibility === "restricted" ? <AccessGrants members={others} levels={current} onChange={setGrants} /> : null}
          </>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Moves the account, with its history and the accounts linked to it, to another workspace of the caller. */
function MoveDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, workspace, reload, memberName } = useFinanceContext();
  const { workspaces } = useWorkspace();
  const nav = useNavigate();
  const act = useAction();
  const targets = workspaces.filter((w) => w.id !== workspace.id);
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [overview, setOverview] = useState(false);
  const [key] = useState(newKey);
  const preview = useLoad(() => (target ? api.previewAccountMove(target, [account.id]) : Promise.resolve(undefined)), [api, account.id, target]);
  const p = preview.data;
  const name = (w: { kind: string; name?: string }) => (w.kind === "personal" ? t("workspace.personalName") : (w.name ?? ""));
  const created = (p?.categories ?? []).filter((c) => c.action === "create");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!p || p.blockers.length > 0) return;
    const vis = p.targetFamily ? visibility : "private";
    if (await act.run(() => api.moveAccounts({ key, target, accountIds: p.group.map((g) => g.accountId), visibility: vis, includeInOverview: overview && vis !== "shared" }))) {
      reload();
      onClose();
      nav(`/w/${target}/accounts/${account.id}`);
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("accounts.move.title")} description={t("accounts.move.hint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error ?? preview.error} />
        <SelectField label={t("accounts.move.target")} value={target} onValueChange={setTarget} options={targets.map((w) => ({ value: w.id, label: name(w) }))} />
        {preview.loading ? <Loading /> : null}
        {p ? (
          <>
            <div className="flex flex-col gap-1" data-testid="move-group">
              <span className="text-sm font-medium">{t("accounts.move.group")}</span>
              <ul className="list-disc pl-5 text-sm">
                {p.group.map((g) => (
                  <li key={g.accountId}>
                    {g.name || t("accounts.move.someoneElses")}
                    {g.reason !== "requested" ? <span className="text-muted-foreground"> — {t(`accounts.move.reason.${g.reason}`)}</span> : null}
                  </li>
                ))}
              </ul>
              {p.group.length > 1 ? <p className="text-xs text-muted-foreground">{t("accounts.move.groupHint")}</p> : null}
            </div>
            <p className="text-sm" data-testid="move-counts">
              {t("accounts.move.counts", p.counts)}
            </p>
            {created.length > 0 ? <p className="text-sm">{t("accounts.move.created", { names: created.map((c) => c.name).join(", ") })}</p> : null}
            {p.droppedGrants.length > 0 ? <p className="text-sm">{t("accounts.move.dropped", { names: [...new Set(p.droppedGrants.map((g) => memberName(g.userId)))].join(", ") })}</p> : null}
            <p className="text-xs text-muted-foreground">{t("accounts.move.budgets")}</p>
            {p.blockers.length > 0 ? (
              <ul className="list-disc pl-5 text-sm text-destructive" role="alert">
                {p.blockers.map((b, i) => (
                  <li key={i}>{b.message}</li>
                ))}
              </ul>
            ) : p.targetFamily ? (
              <>
                <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("accounts.whoUses")} className="self-start">
                  {(["private", "restricted", ...(p.targetManager ? ["shared"] : [])] as Visibility[]).map((v) => (
                    <ToggleGroupItem key={v} value={v} className="h-8 w-auto px-3 text-sm">
                      {t(`accounts.${v}`)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <p className="text-xs text-muted-foreground">{t(`accounts.${visibility}Hint`)}</p>
                {visibility !== "shared" ? <SwitchRow label={t("accounts.includeOverview")} hint={t("accounts.includeOverviewHint")} checked={overview} onChange={setOverview} /> : null}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">{t("accounts.move.personalPrivate")}</p>
            )}
            <p className="text-xs text-muted-foreground">{t("accounts.move.links")}</p>
          </>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!p || p.blockers.length > 0}>
            {t("accounts.move.confirm")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

const ENTRY_KEY: Record<string, string> = {
  opening_balance: "opening",
  income: "income",
  expense: "expense",
  refund: "refund",
  transfer_out: "transferOut",
  transfer_in: "transferIn",
  adjustment: "adjustment",
  lend: "lend",
  borrow: "borrow",
  debt_repayment: "debtRepayment",
};

/** One account: its balance, the month, its history (ledger entries), and what the caller may do with it. */
export function AccountDetail() {
  const { accountId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { api, month, setMonth, workspace, reload, tick, money, userId } = useFinanceContext();
  const { workspaces } = useWorkspace();
  const nav = useNavigate();
  const acc = useLoad(() => api.account(accountId), [api, accountId, tick]);
  const sum = useLoad(() => api.accountSummary(accountId, month), [api, accountId, month, tick]);
  const [voided, setVoided] = useState(false);
  const paged = usePaged((tok) => api.entries(accountId, tok, voided), [api, accountId, voided, tick]);
  const [dialog, setDialog] = useState<"adjust" | "edit" | "access" | "move">();
  const act = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  if (acc.loading) return <Loading />;
  if (!acc.data) return <ErrorAlert error={acc.error} />;
  const a = acc.data;
  async function archive() {
    if (a.balance !== 0) {
      if (await confirm({ message: t("accounts.archiveBlocked"), confirmLabel: t("accounts.transferFirst"), destructive: false })) nav(`/w/${workspace.id}/transfer`);
      return;
    }
    if (!(await confirm({ message: t("accounts.archiveConfirm"), confirmLabel: t("accounts.archive"), destructive: false }))) return;
    if (await act.run(() => api.archiveAccount(a.id))) {
      reload();
      nav(`/w/${workspace.id}/accounts`);
    }
  }
  async function del() {
    if (!(await confirm({ message: t("accounts.deleteConfirm") }))) return;
    if (await act.run(() => api.deleteAccount(a.id))) {
      reload();
      nav(`/w/${workspace.id}/accounts`);
    }
  }
  return (
    <>
      {confirmDialog}
      {dialog === "adjust" ? <AdjustDialog account={a} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "edit" ? <EditDialog account={a} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "access" ? <AccessDialog account={a} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "move" ? <MoveDialog account={a} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={`${t(`accounts.types.${a.type}`)} · ${a.currency}`}
        actions={
          <>
            <div className="flex flex-wrap items-center gap-2">
              {a.archived ? <Badge>{t("accounts.archivedBadge")}</Badge> : null}
              <Button variant="outline" size="sm" asChild>
                <Link to={`/w/${workspace.id}/accounts`}>{t("common.back")}</Link>
              </Button>
            </div>
          </>
        }
      >
        {a.name}
      </PageTitle>
      <ErrorAlert error={act.error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">{a.liability ? (a.balance < 0 ? t("accounts.creditBalance") : t("accounts.amountOwed")) : t("accounts.balance")}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            <FitText compact={<Amount minor={Math.abs(a.balance)} currency={a.currency} kind={a.liability && a.balance < 0 ? "in" : undefined} compact />}>
              <Amount minor={Math.abs(a.balance)} currency={a.currency} kind={a.liability && a.balance < 0 ? "in" : undefined} />
            </FitText>
            {a.liability && a.balance < 0 ? <p className="text-xs font-normal text-muted-foreground">{t("accounts.creditBalanceHint")}</p> : null}
            {a.liability && a.creditLimit > 0 ? (
              <p className="text-xs font-normal text-muted-foreground">{t("accounts.limitLine", { limit: money(a.creditLimit, a.currency), available: money(Math.max(0, a.creditLimit - a.balance), a.currency) })}</p>
            ) : null}
            {a.allocated > 0 ? (
              <div className="mt-1 text-xs font-normal text-muted-foreground" data-testid="account-allocation" title={t("accounts.freeBalanceHint")}>
                <p>{t("accounts.allocatedToGoals", { amount: money(a.allocated, a.currency) })}</p>
                <p className={a.available < 0 ? "text-destructive" : undefined}>{t("accounts.freeBalance", { amount: money(a.available, a.currency) })}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("accounts.openingBalance")}</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">
            <FitText compact={<Amount minor={a.opening} currency={a.currency} compact />}>
              <Amount minor={a.opening} currency={a.currency} />
            </FitText>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">{t("accounts.visibility")}</CardTitle>
          </CardHeader>
          <CardContent className="text-lg font-semibold">{t(`accounts.${a.visibility}`)}</CardContent>
        </Card>
      </div>
      <Actions className="max-sm:gap-1">
        {a.canWrite ? (
          <Button size="sm" variant="outline" onClick={() => setDialog("adjust")} title={t("accounts.adjust")}>
            <Scale aria-hidden="true" />
            <span className="max-sm:sr-only">{t("accounts.adjust")}</span>
          </Button>
        ) : null}
        {a.canManage ? (
          <>
            <Button size="sm" variant="outline" className={tone.edit} onClick={() => setDialog("edit")} title={t("accounts.edit")}>
              <Pencil aria-hidden="true" />
              <span className="max-sm:sr-only">{t("accounts.edit")}</span>
            </Button>
            {workspace.kind === "family" ? (
              <Button size="sm" variant="outline" onClick={() => setDialog("access")} title={t("accounts.access")}>
                <Share2 aria-hidden="true" />
                <span className="max-sm:sr-only">{t("accounts.access")}</span>
              </Button>
            ) : null}
            {a.ownerUserId === userId && workspaces.length > 1 ? (
              <Button size="sm" variant="outline" onClick={() => setDialog("move")} title={t("accounts.move.button")}>
                <ArrowRightLeft aria-hidden="true" />
                <span className="max-sm:sr-only">{t("accounts.move.button")}</span>
              </Button>
            ) : null}
            {!a.archived ? (
              <Button size="sm" variant="outline" onClick={() => void archive()} title={t("accounts.archive")}>
                <Archive aria-hidden="true" />
                <span className="max-sm:sr-only">{t("accounts.archive")}</span>
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" className={tone.danger} onClick={() => void del()} title={t("common.delete")}>
              <Trash2 aria-hidden="true" />
              <span className="max-sm:sr-only">{t("common.delete")}</span>
            </Button>
          </>
        ) : null}
      </Actions>
      {a.type === "credit_card" ? <InstallmentsCard account={a} /> : null}
      <Tabs defaultValue="summary">
        <TabsList>
          <TabsTrigger value="summary">{t("accounts.summary")}</TabsTrigger>
          <TabsTrigger value="history">{t("accounts.history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="summary" className="flex flex-col gap-4">
          <MonthStepper value={month} onChange={setMonth} locale={i18n.resolvedLanguage} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
          <ErrorAlert error={sum.error} />
          {sum.data ? (
            <StatGrid columns={3}>
              <StatCard label={t("dashboard.income")} compact={<Amount minor={sum.data.income} currency={a.currency} kind="in" compact />}>
                <Amount minor={sum.data.income} currency={a.currency} kind="in" />
              </StatCard>
              <StatCard label={t("dashboard.expense")} compact={<Amount minor={sum.data.expense} currency={a.currency} kind="out" compact />}>
                <Amount minor={sum.data.expense} currency={a.currency} kind="out" />
              </StatCard>
              <StatCard label={t("dashboard.net")} compact={<Amount minor={Math.abs(sum.data.net)} currency={a.currency} kind={sum.data.net >= 0 ? "in" : "out"} compact />}>
                <Amount minor={Math.abs(sum.data.net)} currency={a.currency} kind={sum.data.net >= 0 ? "in" : "out"} />
              </StatCard>
              <StatCard label={t("accounts.transfersIn")} compact={<Amount minor={sum.data.transfersIn} currency={a.currency} compact />}>
                <Amount minor={sum.data.transfersIn} currency={a.currency} />
              </StatCard>
              <StatCard label={t("accounts.transfersOut")} compact={<Amount minor={sum.data.transfersOut} currency={a.currency} compact />}>
                <Amount minor={sum.data.transfersOut} currency={a.currency} />
              </StatCard>
              <StatCard label={t("accounts.adjustments")} compact={<Amount minor={Math.abs(sum.data.adjustments)} currency={a.currency} compact />}>
                <Amount minor={Math.abs(sum.data.adjustments)} currency={a.currency} />
              </StatCard>
            </StatGrid>
          ) : null}
          <p className="text-xs text-muted-foreground">{t("accounts.transfersNote")}</p>
        </TabsContent>
        <TabsContent value="history" className="flex flex-col gap-3">
          <SwitchRow label={t("accounts.showVoided")} checked={voided} onChange={setVoided} />
          {paged.loading ? <Loading /> : <ErrorAlert error={paged.error} />}
          <DataTable
            rows={paged.items ?? []}
            rowKey={(e) => e.id}
            columns={[
              { header: t("form.date"), cell: (e) => formatDate(e.occurredOn, i18n.resolvedLanguage) },
              {
                header: t("accounts.entry"),
                cell: (e) => (
                  <span className={e.reversed ? "line-through opacity-60" : undefined}>
                    {t(`accounts.entries.${ENTRY_KEY[e.entryType] ?? "adjustment"}`)}
                    {e.reason ? ` — ${e.reason}` : ""}
                  </span>
                ),
              },
              { header: t("form.amount"), className: "text-right", cell: (e) => <Amount minor={e.amount} currency={e.currency} kind={e.direction === (a.liability ? "debit" : "credit") ? "in" : "out"} /> },
            ]}
          />
          <LoadMore paged={paged} />
        </TabsContent>
      </Tabs>
    </>
  );
}
