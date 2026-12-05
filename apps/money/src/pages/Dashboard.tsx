import { Button, Card, CardContent, CardHeader, CardTitle, ErrorAlert, Loading, MonthStepper, PageTitle, Progress, progressTone, RankedBars, StatCard, StatGrid, StatGroup, useLoad, Amount, PerCurrency, CategoryIcon } from "@huponx/ui-kit";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CompleteDialog } from "../components/CompleteDialog";
import { CardDueLine } from "../components/CardDueLine";
import { DebtDueLine } from "../components/DebtDueLine";
import { InstallmentDueLine } from "../components/InstallmentDueLine";
import { TransactionLine } from "../components/TransactionRow";
import { Hidden, useFinanceContext } from "../context";
import type { BudgetLine, CardDue, InstallmentDue, Ranked, Transaction } from "../finance";

/** The categories or the members, biggest first, each bar relative to the total (the eight biggest). */
function SpendingBars({ items, name, icon }: { items: Ranked[]; name: (id: string) => string; icon?: (id: string) => React.ReactNode }) {
  const { money } = useFinanceContext();
  const total = items.reduce((s, r) => s + r.amount, 0);
  return <RankedBars items={items.slice(0, 8).map((r) => ({ id: r.id, label: name(r.id), icon: icon?.(r.id), amount: money(r.amount), share: total ? (r.amount / total) * 100 : 0 }))} />;
}

function BudgetBlock({ workspace, categories }: { workspace: BudgetLine; categories: BudgetLine[] }) {
  const { t } = useTranslation();
  const { money, categoryName, workspace: ws } = useFinanceContext();
  const near = [...categories]
    .filter((c) => c.hasBudget && c.budget > 0)
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget)
    .slice(0, 4);
  if (!workspace.hasBudget && near.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("dashboard.noBudget")}</p>;
  }
  const pct = workspace.hasBudget && workspace.budget > 0 ? (workspace.spent / workspace.budget) * 100 : 0;
  return (
    <div className="flex flex-col gap-4">
      {workspace.hasBudget ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-sm">
            <span>{t("dashboard.budgetSpent", { spent: money(workspace.spent), budget: money(workspace.budget) })}</span>
            <span className={workspace.remaining < 0 ? "text-destructive" : "text-muted-foreground"}>{t("dashboard.left", { amount: money(workspace.remaining) })}</span>
          </div>
          <Progress value={Math.min(100, pct)} tone={progressTone(pct)} aria-label={t("dashboard.budget")} className="h-2.5" />
        </div>
      ) : null}
      {near.map((c) => {
        const p = (c.spent / c.budget) * 100;
        return (
          <div key={c.categoryId} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="truncate">{categoryName(c.categoryId)}</span>
              <span className="tabular-nums text-muted-foreground">{t("dashboard.left", { amount: money(c.remaining) })}</span>
            </div>
            <Progress value={Math.min(100, p)} tone={progressTone(p)} aria-label={categoryName(c.categoryId)} className="h-2" />
          </div>
        );
      })}
      <Link to={`/w/${ws.id}/budgets`} className="self-start text-sm text-primary underline-offset-4 hover:underline">
        {t("dashboard.allBudgets")}
      </Link>
    </div>
  );
}

/** How many lines of the upcoming list are shown before "Show more". */
const UPCOMING_SHOWN = 3;

/** Where the money is, how much was spent, how much is left. In a family the numbers are the family's, the same for every member. */
export function Dashboard() {
  const { t, i18n } = useTranslation();
  const ctx = useFinanceContext();
  const { api, month, setMonth, workspace, family, categoryName, categoryOf, memberName, currency, money, tick, balanceNode, canWrite, manager, userId } = ctx;
  const d = useLoad(() => api.dashboard(month), [api, month, tick]);
  const [completing, setCompleting] = useState<Transaction>();
  const [showAll, setShowAll] = useState(false);
  if (d.loading) return <Loading />;
  if (!d.data) return <ErrorAlert error={d.error} />;
  const r = d.data;
  const cur = (list: { currency: string; amount: number }[]) => list.find((m) => m.currency === currency)?.amount ?? 0;
  const delta = (now: number, prev: number) => (prev === 0 ? undefined : Math.round(((now - prev) / prev) * 100));
  const incDelta = delta(cur(r.income), cur(r.previousIncome));
  const expDelta = delta(cur(r.expense), cur(r.previousExpense));
  const net = cur(r.income) - cur(r.expense);
  const assetAccounts = r.accounts.filter((a) => !a.liability);
  const cards = r.accounts.filter((a) => a.liability);
  // planned transactions and the next payments of the debts, one list by date
  const upcoming = [
    ...r.upcoming.map((x) => ({ date: x.occurredOn, tx: x, debt: undefined, inst: undefined as InstallmentDue | undefined, card: undefined as CardDue | undefined })),
    ...r.upcomingDebts.map((x) => ({ date: x.dueOn, tx: undefined, debt: x, inst: undefined, card: undefined })),
    ...r.upcomingInstallments.map((x) => ({ date: x.dueOn, tx: undefined, debt: undefined, inst: x, card: undefined })),
    ...r.upcomingCards.map((x) => ({ date: x.dueOn, tx: undefined, debt: undefined, inst: undefined, card: x })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <PageTitle
        description={family ? t("dashboard.familyHint") : undefined}
        actions={
          <>
            <MonthStepper value={month} onChange={setMonth} locale={i18n.resolvedLanguage} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
          </>
        }
      >
        {t("nav.dashboard")}
      </PageTitle>
      <ErrorAlert error={d.error} />
      {r.overdueDebts > 0 ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          <Link to={`/w/${workspace.id}/debts`} className="underline-offset-4 hover:underline">
            {t("dashboard.overdue", { count: r.overdueDebts })}
          </Link>
        </p>
      ) : null}
      {r.overdueInstallments > 0 ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" data-testid="overdue-installments">
          {t("dashboard.overdueInstallments", { count: r.overdueInstallments })}
        </p>
      ) : null}
      <StatGrid columns={2} className="lg:grid-cols-4">
        <StatCard
          label={family ? t("dashboard.familyAssets") : t("dashboard.assets")}
          compact={
            <Hidden>
              <PerCurrency list={r.assets} compact />
            </Hidden>
          }
        >
          <Hidden>
            <PerCurrency list={r.assets} />
          </Hidden>
        </StatCard>
        <StatCard
          label={t("dashboard.liabilities")}
          compact={
            <Hidden>
              <PerCurrency list={r.liabilities} compact />
            </Hidden>
          }
        >
          <Hidden>
            <PerCurrency list={r.liabilities} />
          </Hidden>
        </StatCard>
        <StatCard
          label={t("dashboard.netWorth")}
          compact={
            <Hidden>
              <PerCurrency list={r.netWorth} compact />
            </Hidden>
          }
        >
          <Hidden>
            <PerCurrency list={r.netWorth} />
          </Hidden>
        </StatCard>
        <StatCard
          label={t("dashboard.receivablesPayables")}
          compact={
            <div className="flex flex-col">
              <span className="text-xs font-normal text-muted-foreground sm:text-sm">{t("dashboard.receivables")}</span>
              <Hidden>
                <PerCurrency list={r.receivables} compact />
              </Hidden>
              <span className="mt-1.5 text-xs font-normal text-muted-foreground sm:text-sm">{t("dashboard.payables")}</span>
              <Hidden>
                <PerCurrency list={r.payables} compact />
              </Hidden>
            </div>
          }
        >
          {/* two figures under one name: each has a small name of its own, and the amount is the size of the figure of any other card */}
          <div className="flex flex-col">
            <span className="text-xs font-normal text-muted-foreground sm:text-sm">{t("dashboard.receivables")}</span>
            <Hidden>
              <PerCurrency list={r.receivables} />
            </Hidden>
            <span className="mt-1.5 text-xs font-normal text-muted-foreground sm:text-sm">{t("dashboard.payables")}</span>
            <Hidden>
              <PerCurrency list={r.payables} />
            </Hidden>
          </div>
        </StatCard>
      </StatGrid>
      {r.privateAccounts ? (
        <p className="text-sm text-muted-foreground" data-testid="private-aggregate">
          <Hidden>{t("dashboard.privateAggregate", { count: r.privateAccounts.accounts, amount: r.privateAccounts.assets.map((m) => money(m.amount, m.currency)).join(" · ") })}</Hidden>
        </p>
      ) : null}
      {upcoming.length > 0 ? (
        <Card data-testid="upcoming">
          <CardHeader>
            <CardTitle>{t("dashboard.upcoming")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("dashboard.upcomingHint")}</p>
          </CardHeader>
          <CardContent className="divide-y">
            {(showAll ? upcoming : upcoming.slice(0, UPCOMING_SHOWN)).map((x) =>
              x.debt ? (
                <DebtDueLine key={`debt-${x.debt.debtId}`} due={x.debt} canWrite={canWrite} />
              ) : x.inst ? (
                <InstallmentDueLine key={`inst-${x.inst.planId}`} due={x.inst} />
              ) : x.card ? (
                <CardDueLine key={`card-${x.card.accountId}`} due={x.card} />
              ) : x.tx ? (
                <TransactionLine
                  key={x.tx.id}
                  tx={x.tx}
                  today={r.today}
                  actions={
                    canWrite && (x.tx.createdBy === userId || manager) ? (
                      <Button variant="outline" size="sm" className="shrink-0" onClick={() => x.tx && setCompleting(x.tx)}>
                        <CircleCheck aria-hidden="true" />
                        <span className="max-sm:sr-only">{t("transactions.complete")}</span>
                      </Button>
                    ) : null
                  }
                />
              ) : null,
            )}
            {upcoming.length > UPCOMING_SHOWN ? (
              <div className="pt-2.5">
                <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)} data-testid="upcoming-more">
                  {showAll ? t("dashboard.upcomingLess") : t("dashboard.upcomingMore", { count: upcoming.length - UPCOMING_SHOWN })}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      <StatGroup
        items={[
          {
            id: "income",
            label: family ? t("dashboard.familyIncome") : t("dashboard.income"),
            value: <Amount minor={cur(r.income)} kind="in" />,
            compact: <Amount minor={cur(r.income)} kind="in" compact />,
            note: incDelta !== undefined ? t("dashboard.vsLast", { pct: incDelta }) : undefined,
          },
          {
            id: "expense",
            label: family ? t("dashboard.familyExpense") : t("dashboard.expense"),
            value: <Amount minor={cur(r.expense)} kind="out" />,
            compact: <Amount minor={cur(r.expense)} kind="out" compact />,
            note: expDelta !== undefined ? t("dashboard.vsLast", { pct: expDelta }) : undefined,
          },
          { id: "net", label: t("dashboard.net"), value: <Amount minor={Math.abs(net)} kind={net >= 0 ? "in" : "out"} /> },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-2 lg:[&>:last-child:nth-child(odd)]:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.budgetUsage")}</CardTitle>
          </CardHeader>
          <CardContent>
            <BudgetBlock workspace={r.workspaceBudget} categories={r.categoryBudgets} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.byCategory")}</CardTitle>
          </CardHeader>
          <CardContent>
            {r.byCategory.length ? <SpendingBars items={r.byCategory} name={categoryName} icon={(id) => <CategoryIcon category={categoryOf(id)} />} /> : <p className="text-sm text-muted-foreground">{t("dashboard.nothingSpent")}</p>}
          </CardContent>
        </Card>
        {family ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("dashboard.byMember")}</CardTitle>
            </CardHeader>
            <CardContent>{r.byMember.length ? <SpendingBars items={r.byMember} name={memberName} /> : <p className="text-sm text-muted-foreground">{t("dashboard.nothingSpent")}</p>}</CardContent>
          </Card>
        ) : null}
        <Card data-testid="savings-card">
          <CardHeader>
            <CardTitle>{t("dashboard.savings")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {r.savingsTotal.length === 0 || r.savingsTotal.every((m) => m.amount === 0) ? (
              <p className="text-sm text-muted-foreground">{t("dashboard.savingsEmpty")}</p>
            ) : (
              <>
                <span className="text-sm text-muted-foreground">{t("dashboard.savingsSaved")}</span>
                <Hidden>
                  <PerCurrency list={r.savingsTotal} className="text-lg font-semibold" />
                </Hidden>
              </>
            )}
            {r.underfundedGoals > 0 ? (
              <p className="text-sm text-destructive" data-testid="dashboard-underfunded">
                {t("dashboard.underfunded", { count: r.underfundedGoals })}
              </p>
            ) : null}
            <Link to={`/w/${workspace.id}/savings`} className="self-start text-sm text-primary underline-offset-4 hover:underline">
              {t("dashboard.allSavings")}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("dashboard.accounts")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {assetAccounts.length === 0 && cards.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("dashboard.noAccounts")}{" "}
                <Link className="text-primary underline-offset-4 hover:underline" to={`/w/${workspace.id}/accounts`}>
                  {t("dashboard.addAccount")}
                </Link>
              </p>
            ) : null}
            {[...assetAccounts, ...cards].map((a) => (
              <Link key={a.id} to={`/w/${workspace.id}/accounts/${a.id}`} className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                <span className="truncate">{a.name}</span>
                <span className="tabular-nums">{balanceNode(a)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
      {completing ? <CompleteDialog tx={completing} onClose={() => setCompleting(undefined)} /> : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.recent")}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">{r.recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("transactions.empty")}</p> : r.recent.map((x) => <TransactionLine key={x.id} tx={x} />)}</CardContent>
      </Card>
    </>
  );
}
