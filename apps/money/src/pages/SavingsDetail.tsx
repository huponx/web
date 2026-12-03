import {
  Actions,
  Amount,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DatePicker,
  ErrorAlert,
  formatDate,
  LoadMore,
  Loading,
  MoneyField,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  tone,
  useAction,
  useConfirm,
  useLoad,
  usePaged,
} from "@huponx/ui-kit";
import { ArchiveRestore, Archive, CircleCheck, HandCoins, Link2, Pencil, PiggyBank, RotateCcw, Share2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { AccessGrants, grantList } from "../components/AccessGrants";
import type { GrantLevel } from "../components/AccessGrants";
import { GoalBadges, GoalProgress } from "../components/SavingsParts";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { SavingsAllocation, SavingsGoal, Transaction, Visibility } from "../finance";
import { REMINDER_DAYS } from "./Savings";

/** Confirms that the goal did its job. What it still holds goes back to its accounts, or stays on the goal. */
function MarkUsedDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, reload, money } = useFinanceContext();
  const act = useAction();
  const [release, setRelease] = useState("release");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await act.run(() => api.markSavingsGoalUsed(goal.id, { key, releaseUnused: goal.allocated > 0 && release === "release" }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.markUsedTitle")} description={t("savings.markUsedHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {goal.allocated > 0 ? (
          <SelectField
            label={t("savings.unused")}
            value={release}
            onValueChange={setRelease}
            options={[
              { value: "release", label: t("savings.releaseRest", { amount: money(goal.allocated, goal.currency) }) },
              { value: "keep", label: t("savings.keepRest", { amount: money(goal.allocated, goal.currency) }) },
            ]}
          />
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy}>
            {t("savings.markUsed")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Gives money of the goal to an expense or a transfer of this month that exists: nothing is posted, the goal is only told. */
function LinkDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, money, month, accountName } = useFinanceContext();
  const act = useAction();
  const list = useLoad(() => api.transactions({ month, status: "posted" }, ""), [api, month]);
  const heldOn = (id: string) => goal.allocations.find((a) => !a.masked && a.accountId === id)?.amount ?? 0;
  const sourceOf = (x: Transaction) => (x.type === "transfer" ? x.fromAccountId : x.accountId);
  // what can still be covered: it left an account the goal holds money on, and is not covered by goals already
  const left = (x: Transaction) => x.amount - x.savingsUses.reduce((n, u) => n + u.amount, 0);
  const options = (list.data?.items ?? []).filter((x) => (x.type === "expense" || x.type === "transfer") && !x.voided && !x.debtPaymentId && heldOn(sourceOf(x)) > 0 && left(x) > 0);
  const [txId, setTxId] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [key] = useState(newKey);
  const chosen = options.find((x) => x.id === txId);
  const most = chosen ? Math.min(heldOn(sourceOf(chosen)), left(chosen)) : 0;
  const label = (x: Transaction) => `${formatDate(x.occurredOn, i18n.resolvedLanguage)} · ${x.type === "transfer" ? t("form.transfer") : t("form.expense")} · ${accountName(sourceOf(x))}`;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen || !amount || amount > most) return;
    if (await act.run(() => api.useSavings(goal.id, { key, transactionId: chosen.id, amount }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.linkTitle")} description={t("savings.linkHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {list.loading && !list.data ? <Loading /> : null}
        {list.data && options.length === 0 ? <p className="text-sm text-muted-foreground">{t("savings.linkNone")}</p> : null}
        {options.length > 0 ? (
          <SelectField
            label={t("savings.linkChoose")}
            value={txId}
            onValueChange={(v) => {
              setTxId(v);
              const x = options.find((o) => o.id === v);
              setAmount(x ? Math.min(heldOn(sourceOf(x)), left(x)) : null);
            }}
            options={options.map((x) => ({ value: x.id, label: label(x), detail: money(x.amount, x.currency) }))}
          />
        ) : null}
        {chosen ? <MoneyField label={t("savings.linkAmount")} value={amount} onValueChange={(v) => setAmount(v === null ? null : Math.min(v, most))} currency={goal.currency} shorthand locale={i18n.resolvedLanguage} /> : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!chosen || !amount}>
            {t("savings.linkPayment")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Set money of an account aside for the goal. The picker shows what is available on each account (its balance minus what the goals already claim). */
function ContributeDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload, money, today } = useFinanceContext();
  const act = useAction();
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === goal.currency);
  const [accountId, setAccountId] = useState(usable.find((a) => a.available > 0)?.id ?? usable[0]?.id ?? "");
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  const available = usable.find((a) => a.id === accountId)?.available ?? 0;
  const over = !!amount && amount > Math.max(0, available);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || over || !accountId) return;
    if (await act.run(() => api.contributeSavings(goal.id, { key, accountId, amount, date, note: note.trim() }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.contribute")} description={t("savings.contributeHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        {usable.length === 0 ? <p className="text-sm text-muted-foreground">{t("savings.noAccounts", { currency: goal.currency })}</p> : null}
        <SelectField label={t("savings.account")} value={accountId} onValueChange={setAccountId} options={usable.map((a) => ({ value: a.id, label: a.name, detail: t("savings.availableOf", { amount: money(a.available, a.currency) }) }))} />
        <MoneyField
          label={t("form.amount")}
          value={amount}
          onValueChange={setAmount}
          currency={goal.currency}
          shorthand
          locale={i18n.resolvedLanguage}
          error={over ? t("savings.overAvailable", { amount: money(Math.max(0, available), goal.currency) }) : undefined}
        />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("form.date")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || date)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("form.date")} />
        </div>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || over || !accountId}>
            {t("savings.contribute")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Release money the goal holds on an account (nothing moves: it only becomes available there again). */
function WithdrawDialog({ goal, account, onClose }: { goal: SavingsGoal; account?: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, money, accountName, today } = useFinanceContext();
  const act = useAction();
  const held = goal.allocations;
  const [accountId, setAccountId] = useState(account ?? held[0]?.accountId ?? "");
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  const holds = held.find((h) => h.accountId === accountId)?.amount ?? 0;
  const over = !!amount && amount > holds;
  const label = (h: SavingsAllocation) => (h.masked ? t("common.privateAccount") : accountName(h.accountId));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || over || !accountId) return;
    if (await act.run(() => api.withdrawSavings(goal.id, { key, accountId, amount, date: today(), note: note.trim() }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.withdraw")} description={t("savings.withdrawHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <SelectField label={t("savings.account")} value={accountId} onValueChange={setAccountId} options={held.map((h) => ({ value: h.accountId, label: label(h), detail: t("savings.heldOn", { amount: money(h.amount, goal.currency) }) }))} />
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={goal.currency} shorthand locale={i18n.resolvedLanguage} error={over ? t("savings.overAllocation", { amount: money(holds, goal.currency) }) : undefined} />
        <Button type="button" variant="outline" size="sm" className="self-end" onClick={() => setAmount(holds)}>
          {t("savings.all")}
        </Button>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || over || !accountId}>
            {t("savings.withdraw")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function EditGoalDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState(goal.name);
  const [note, setNote] = useState(goal.note);
  const [target, setTarget] = useState<number | null>(goal.target);
  const [targetDate, setTargetDate] = useState(goal.targetDate);
  const [monthly, setMonthly] = useState<number | null>(goal.monthly || null);
  const [day, setDay] = useState(goal.reminderDay ? String(goal.reminderDay) : "none");
  const valid = name.trim() !== "" && !!target && target > 0;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !target) return;
    if (await act.run(() => api.updateSavingsGoal(goal, { name: name.trim(), note: note.trim(), target, targetDate, monthly: monthly ?? 0, reminderDay: day === "none" ? 0 : Number(day) }))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.edit")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextField label={t("savings.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        <MoneyField label={t("savings.target")} value={target} onValueChange={setTarget} currency={goal.currency} shorthand locale={i18n.resolvedLanguage} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("savings.targetDate")}</span>
          <DatePicker value={targetDate} onChange={setTargetDate} locale={i18n.resolvedLanguage} clearable aria-label={t("savings.targetDate")} />
        </div>
        <MoneyField label={t("savings.monthly")} value={monthly} onValueChange={setMonthly} currency={goal.currency} shorthand locale={i18n.resolvedLanguage} />
        <SelectField label={t("savings.reminderDay")} hint={t("savings.reminderDayHint")} value={day} onValueChange={setDay} options={[{ value: "none", label: t("common.none") }, ...REMINDER_DAYS.map((d) => ({ value: d, label: d }))]} />
        <TextField label={t("savings.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Who sees the goal. It never changes who sees the accounts it draws from. */
function AccessDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, reload, members, manager } = useFinanceContext();
  const act = useAction();
  const [visibility, setVisibility] = useState<Visibility>(goal.visibility);
  const [levels, setLevels] = useState<Record<string, GrantLevel>>(() => Object.fromEntries(goal.grants.map((g) => [g.userId, g.level])));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await act.run(() => api.setSavingsAccess(goal, visibility, grantList(levels)))) {
      reload();
      onClose();
    }
  }
  const vis: Visibility[] = ["private", "restricted", ...(manager || goal.visibility === "shared" ? (["shared"] as Visibility[]) : [])];
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.access")} description={t("savings.accessHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("savings.access")} className="self-start">
          {vis.map((v) => (
            <ToggleGroupItem key={v} value={v} className="h-8 w-auto px-3 text-sm">
              {t(`savings.visibility.${v}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{t(`savings.visibilityHint.${visibility}`)}</p>
        {visibility === "restricted" ? <AccessGrants members={members.filter((m) => m.userId !== goal.ownerUserId)} levels={levels} onChange={setLevels} /> : null}
        <Actions>
          <Button type="submit" busy={act.busy}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** One goal: progress, where the money is set aside (an account the caller cannot see is "private account"), the history and what can be done. */
export function SavingsDetail() {
  const { goalId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { api, tick, reload, workspace, accountName, money, memberName } = useFinanceContext();
  const g = useLoad(() => api.savingsGoal(goalId), [api, goalId, tick]);
  const paged = usePaged((tok) => api.savingsEntries({ goalId }, tok), [api, goalId, tick]);
  const [dialog, setDialog] = useState<"contribute" | "withdraw" | "edit" | "access" | "used" | "link">();
  const [from, setFrom] = useState<string>();
  const act = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  if (g.loading && !g.data) return <Loading />;
  if (!g.data) return <ErrorAlert error={g.error} />;
  const goal = g.data;
  const label = (h: SavingsAllocation) => (h.masked ? t("common.privateAccount") : accountName(h.accountId));
  async function archive() {
    if (!(await confirm({ message: t("savings.archiveConfirm"), confirmLabel: t("savings.archive"), destructive: false }))) return;
    if (await act.run(() => api.archiveSavingsGoal(goal.id))) reload();
  }
  async function restore() {
    if (await act.run(() => api.restoreSavingsGoal(goal.id))) reload();
  }
  async function reopen() {
    if (await act.run(() => api.reopenSavingsGoal(goal.id))) reload();
  }
  const used = goal.status === "used";
  return (
    <>
      {confirmDialog}
      {dialog === "contribute" ? <ContributeDialog goal={goal} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "withdraw" ? <WithdrawDialog goal={goal} account={from} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "used" ? <MarkUsedDialog goal={goal} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "link" ? <LinkDialog goal={goal} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "edit" ? <EditGoalDialog goal={goal} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "access" ? <AccessDialog goal={goal} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={goal.note || undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <GoalBadges goal={goal} />
            <Button variant="outline" size="sm" asChild>
              <Link to={`/w/${workspace.id}/savings`}>{t("savings.back")}</Link>
            </Button>
          </div>
        }
      >
        {goal.name}
      </PageTitle>
      <ErrorAlert error={act.error} />
      <Card>
        <CardContent className="flex flex-col gap-3">
          <GoalProgress goal={goal} />
          {goal.expected > 0 && goal.pace !== "completed" ? <p className="text-xs text-muted-foreground">{t("savings.expected", { amount: money(goal.expected, goal.currency) })}</p> : null}
          {goal.underfunded ? (
            <p role="status" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm" data-testid="underfunded-note">
              {t("savings.underfundedHint", { amount: money(goal.shortfall, goal.currency) })}
            </p>
          ) : null}
        </CardContent>
      </Card>
      {!goal.archived ? (
        <Actions className="max-sm:justify-end max-sm:gap-1">
          {goal.canWrite ? (
            <>
              {used ? null : (
                <Button onClick={() => setDialog("contribute")} data-testid="contribute" title={t("savings.contribute")}>
                  <PiggyBank aria-hidden="true" />
                  <span className="max-sm:sr-only">{t("savings.contribute")}</span>
                </Button>
              )}
              <Button
                variant="outline"
                disabled={goal.allocations.length === 0}
                onClick={() => {
                  setFrom(undefined);
                  setDialog("withdraw");
                }}
                data-testid="withdraw"
                title={t("savings.withdraw")}
              >
                <HandCoins aria-hidden="true" />
                <span className="max-sm:sr-only">{t("savings.withdraw")}</span>
              </Button>
              {used ? null : (
                <>
                  <Button variant="outline" onClick={() => setDialog("link")} data-testid="link-payment" title={t("savings.linkPayment")}>
                    <Link2 aria-hidden="true" />
                    <span className="max-sm:sr-only">{t("savings.linkPayment")}</span>
                  </Button>
                  <Button variant="outline" onClick={() => setDialog("used")} data-testid="mark-used" title={t("savings.markUsed")}>
                    <CircleCheck aria-hidden="true" />
                    <span className="max-sm:sr-only">{t("savings.markUsed")}</span>
                  </Button>
                </>
              )}
              <Button variant="outline" className={tone.edit} onClick={() => setDialog("edit")} title={t("savings.edit")}>
                <Pencil aria-hidden="true" />
                <span className="max-sm:sr-only">{t("savings.edit")}</span>
              </Button>
            </>
          ) : null}
          {goal.canManage ? (
            <>
              {workspace.kind === "family" ? (
                <Button variant="outline" onClick={() => setDialog("access")} title={t("savings.access")}>
                  <Share2 aria-hidden="true" />
                  <span className="max-sm:sr-only">{t("savings.access")}</span>
                </Button>
              ) : null}
              {used ? (
                <Button variant="outline" onClick={() => void reopen()} data-testid="reopen" title={t("savings.reopen")}>
                  <RotateCcw aria-hidden="true" />
                  <span className="max-sm:sr-only">{t("savings.reopen")}</span>
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => void archive()} title={t("savings.archive")}>
                <Archive aria-hidden="true" />
                <span className="max-sm:sr-only">{t("savings.archive")}</span>
              </Button>
            </>
          ) : null}
        </Actions>
      ) : goal.canManage ? (
        <Actions className="max-sm:justify-end max-sm:gap-1">
          <Button variant="outline" onClick={() => void restore()} title={t("savings.restore")}>
            <ArchiveRestore aria-hidden="true" />
            <span className="max-sm:sr-only">{t("savings.restore")}</span>
          </Button>
        </Actions>
      ) : null}
      {used && !goal.archived ? <p className="text-sm text-muted-foreground">{t("savings.usedNote")}</p> : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("savings.allocations")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {goal.allocations.length === 0 ? <p className="text-sm text-muted-foreground">{t("savings.noAllocations")}</p> : null}
          {goal.allocations.map((h) => (
            <div key={h.accountId} className="flex items-center justify-between gap-2 text-sm" data-testid="allocation">
              <span className="truncate">{label(h)}</span>
              <span className="flex items-center gap-2">
                <span className="font-medium tabular-nums">{money(h.amount, goal.currency)}</span>
                {goal.canWrite && !goal.archived ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFrom(h.accountId);
                      setDialog("withdraw");
                    }}
                  >
                    {t("savings.withdraw")}
                  </Button>
                ) : null}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
      <h2 className="text-lg font-semibold">{t("savings.history")}</h2>
      {paged.loading ? <Loading /> : <ErrorAlert error={paged.error} />}
      <DataTable
        empty={t("savings.noHistory")}
        rows={paged.items ?? []}
        rowKey={(e) => e.id}
        columns={[
          { header: t("form.date"), cell: (e) => formatDate(e.occurredOn, i18n.resolvedLanguage) },
          { header: t("savings.account"), className: "hidden sm:table-cell", cell: (e) => (e.accountMasked ? t("common.privateAccount") : accountName(e.accountId)) },
          { header: t("form.note"), className: "hidden md:table-cell", cell: (e) => e.note || memberName(e.createdBy) },
          {
            header: "",
            cell: (e) => (
              <Badge variant={e.kind === "contribution" || e.kind === "unuse" ? "success" : "secondary"}>
                {/* a use names what used the money; the withdrawal made when the goal was marked as used is the part that was not used */}
                {e.kind === "use" && e.debtPaymentId ? t("savings.debtPaid") : e.kind === "withdrawal" && e.closing ? t("savings.unused") : t(`savings.${e.kind}`)}
              </Badge>
            ),
          },
          { header: t("form.amount"), className: "text-right font-medium", cell: (e) => <Amount minor={e.amount} currency={e.currency} kind={e.kind === "contribution" || e.kind === "unuse" ? "in" : undefined} /> },
        ]}
      />
      <LoadMore paged={paged} />
    </>
  );
}
