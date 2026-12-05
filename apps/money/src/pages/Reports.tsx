import {
  CashFlowChart,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorAlert,
  formatCompactMoney,
  LineChart,
  Loading,
  MonthStepper,
  PageTitle,
  RankedBars,
  StatCard,
  StatGrid,
  StickyBar,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToggleGroup,
  ToggleGroupItem,
  useLoad,
  Amount,
  CategoryIcon,
  lineClasses,
} from "@huponx/ui-kit";
import type { LineSeries } from "@huponx/ui-kit";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { TransactionLine } from "../components/TransactionRow";
import { useFinanceContext } from "../context";
import type { Ranked } from "../finance";

/** Bars with a share of a total: the amount and its percentage over each. */
function Bars({ items, name, total, icon }: { items: Ranked[]; name: (id: string) => string; total: number; icon?: (id: string) => React.ReactNode }) {
  const { money } = useFinanceContext();
  const { t } = useTranslation();
  const share = (amount: number) => (total ? (amount / total) * 100 : 0);
  return (
    <RankedBars
      empty={<p className="text-sm text-muted-foreground">{t("reports.nothing")}</p>}
      items={items.map((r) => ({ id: r.id, label: name(r.id), icon: icon?.(r.id), amount: money(r.amount), note: `(${Math.round(share(r.amount))}%)`, share: share(r.amount) }))}
    />
  );
}

/** How many categories the trends chart draws at first; the others are one tap away in its legend. */
const TOP_TRENDS = 5;

/** Income and expense analysis, the cash flow and the trends. No chart library: bars and tables (the CSP allows no inline style). */
export function Reports() {
  const { t, i18n } = useTranslation();
  const { api, month, setMonth, categoryName, categoryOf, memberName, family, money, tick, currency } = useFinanceContext();
  const [months, setMonths] = useState(1);
  const [scope, setScope] = useState<"family" | "mine">("family");
  // the tab is kept when the range changes (the data is read again, and the tabs are not on screen meanwhile)
  const [tab, setTab] = useState("analysis");
  const r = useLoad(() => api.report(month, months, scope), [api, month, months, scope, tick]);
  const lang = i18n.resolvedLanguage;
  const icon = (id: string) => <CategoryIcon category={categoryOf(id)} />;
  // the axes show short amounts (1.2M), the text under a chart the whole amount
  const compact = (minor: number) => formatCompactMoney(minor, currency, lang);
  // the lines are the colour of their category; a colour a second time gets a dashed line, so two of them are told apart
  const trendSeries = useMemo<LineSeries[]>(() => {
    const seen = new Map<string, number>();
    const months = r.data?.trendMonths ?? [];
    return [...(r.data?.trends ?? [])]
      .sort((a, b) => b.monthly.reduce((x, v) => x + v, 0) - a.monthly.reduce((x, v) => x + v, 0))
      .map((x) => {
        const tone = lineClasses(categoryOf(x.categoryId) ?? {});
        const times = seen.get(tone.line) ?? 0;
        seen.set(tone.line, times + 1);
        return { id: x.categoryId, label: categoryName(x.categoryId), values: months.map((_, i) => x.monthly[i] ?? 0), ...tone, dash: [undefined, "6 3", "2 3"][times % 3] };
      });
  }, [r.data, categoryOf, categoryName]);
  // the year in full: "Nov 26" reads as the 26th of November
  const monthLabel = (m: string) => new Intl.DateTimeFormat(lang, { month: "short", year: "numeric" }).format(new Date(`${m}-01`));
  return (
    <>
      <PageTitle>{t("nav.reports")}</PageTitle>
      {/* the month and the filters stay at the top while the page scrolls (the offset cancels the padding of the page); on a phone each takes the whole width */}
      <StickyBar className="flex flex-wrap items-center gap-2">
        <MonthStepper value={month} onChange={setMonth} locale={lang} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
        <ToggleGroup type="single" value={String(months)} onValueChange={(v) => v && setMonths(Number(v))} aria-label={t("reports.range")} className="w-full sm:w-auto">
          {[1, 3, 6, 12].map((n) => (
            <ToggleGroupItem key={n} value={String(n)} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t("reports.months", { count: n })}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {family ? (
          <ToggleGroup type="single" value={scope} onValueChange={(v) => v && setScope(v as "family" | "mine")} aria-label={t("reports.scope")} className="w-full sm:w-auto">
            <ToggleGroupItem value="family" className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t("reports.family")}
            </ToggleGroupItem>
            <ToggleGroupItem value="mine" className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t("reports.mine")}
            </ToggleGroupItem>
          </ToggleGroup>
        ) : null}
      </StickyBar>
      {r.loading ? <Loading /> : <ErrorAlert error={r.error} />}
      {r.data ? (
        <>
          <StatGrid>
            <StatCard label={t("dashboard.income")} compact={<Amount minor={r.data.income} kind="in" compact />}>
              <Amount minor={r.data.income} kind="in" />
            </StatCard>
            <StatCard label={t("dashboard.expense")} compact={<Amount minor={r.data.expense} kind="out" compact />}>
              <Amount minor={r.data.expense} kind="out" />
            </StatCard>
            <StatCard label={t("dashboard.net")} compact={<Amount minor={Math.abs(r.data.net)} kind={r.data.net >= 0 ? "in" : "out"} compact />}>
              <Amount minor={Math.abs(r.data.net)} kind={r.data.net >= 0 ? "in" : "out"} />
            </StatCard>
            <StatCard label={t("reports.previous")} compact={<Amount minor={r.data.previousExpense} compact />}>
              <Amount minor={r.data.previousExpense} />
            </StatCard>
          </StatGrid>
          {r.data.other.length > 0 ? <p className="text-xs text-muted-foreground">{t("budgets.otherCurrencies", { list: r.data.other.map((m) => money(m.amount, m.currency)).join(", ") })}</p> : null}
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full sm:w-fit">
              <TabsTrigger value="analysis" className="flex-1 sm:flex-none">
                {t("reports.analysis")}
              </TabsTrigger>
              <TabsTrigger value="cashflow" className="flex-1 sm:flex-none">
                {t("reports.cashFlow")}
              </TabsTrigger>
              <TabsTrigger value="trends" className="flex-1 sm:flex-none">
                {t("reports.trends")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="analysis" className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>{t("reports.spending")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Bars items={r.data.byCategory} name={categoryName} icon={icon} total={r.data.expense} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>{t("reports.incomeBy")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Bars items={r.data.incomeByCategory} name={categoryName} icon={icon} total={r.data.income} />
                </CardContent>
              </Card>
              {family ? (
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle>{t("dashboard.byMember")}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Bars items={r.data.byMember} name={memberName} total={r.data.expense} />
                  </CardContent>
                </Card>
              ) : null}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>{t("reports.top")}</CardTitle>
                </CardHeader>
                <CardContent className="divide-y">{r.data.top.length === 0 ? <p className="text-sm text-muted-foreground">{t("reports.nothing")}</p> : r.data.top.map((x) => <TransactionLine key={x.id} tx={x} />)}</CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="cashflow">
              <Card>
                <CardContent className="flex flex-col gap-4">
                  <CashFlowChart
                    data={r.data.cashFlow.map((p) => ({ label: monthLabel(p.month), income: p.income, expense: p.expense, net: p.net }))}
                    compact={compact}
                    format={(v) => money(v)}
                    labels={{ income: t("dashboard.income"), expense: t("dashboard.expense"), net: t("dashboard.net") }}
                    ariaLabel={t("reports.cashFlow")}
                  />
                  {/* the figures: a table from sm up, a list on a phone */}
                  <div className="hidden sm:block">
                    <DataTable
                      rows={r.data.cashFlow}
                      rowKey={(p) => p.month}
                      columns={[
                        { header: t("reports.month"), cell: (p) => monthLabel(p.month) },
                        { header: t("dashboard.income"), className: "text-right", cell: (p) => <Amount minor={p.income} kind="in" /> },
                        { header: t("dashboard.expense"), className: "text-right", cell: (p) => <Amount minor={p.expense} kind="out" /> },
                        { header: t("dashboard.net"), className: "text-right", cell: (p) => <Amount minor={Math.abs(p.net)} kind={p.net >= 0 ? "in" : "out"} /> },
                        { header: t("accounts.adjustments"), className: "text-right", cell: (p) => <Amount minor={Math.abs(p.adjustments)} /> },
                      ]}
                    />
                  </div>
                  <ul className="divide-y text-sm sm:hidden">
                    {r.data.cashFlow.map((p) => (
                      <li key={p.month} className="flex items-center justify-between gap-3 py-2">
                        <span className="font-medium">{monthLabel(p.month)}</span>
                        <Amount minor={Math.abs(p.net)} kind={p.net >= 0 ? "in" : "out"} className="font-semibold" />
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted-foreground">{t("accounts.transfersNote")}</p>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="trends">
              <Card>
                <CardContent className="flex flex-col gap-4">
                  <p className="text-sm text-muted-foreground">{t("reports.trendsHint", { count: Math.min(TOP_TRENDS, r.data.trends.length) })}</p>
                  <LineChart labels={r.data.trendMonths.map((m) => monthLabel(m))} series={trendSeries} compact={compact} format={(v) => money(v)} ariaLabel={t("reports.trends")} initialShown={TOP_TRENDS} />
                  <div className="hidden sm:block">
                    <DataTable
                      rows={r.data.trends}
                      rowKey={(x) => x.categoryId}
                      columns={[
                        {
                          header: t("form.category"),
                          cell: (x) => (
                            <span className="inline-flex items-center gap-2">
                              {icon(x.categoryId)}
                              {categoryName(x.categoryId)}
                            </span>
                          ),
                        },
                        ...r.data.trendMonths.map((m, i) => ({ header: m.slice(2), className: "text-right tabular-nums", cell: (x: { monthly: number[] }) => money(x.monthly[i] ?? 0) })),
                        { header: t("reports.average"), className: "text-right tabular-nums", cell: (x) => money(Math.round(x.monthly.reduce((s, v) => s + v, 0) / Math.max(1, x.monthly.length))) },
                      ]}
                    />
                  </div>
                  <ul className="divide-y text-sm sm:hidden">
                    {r.data.trends.map((x) => (
                      <li key={x.categoryId} className="flex items-center justify-between gap-3 py-2">
                        <span className="inline-flex min-w-0 items-center gap-2">
                          {icon(x.categoryId)}
                          <span className="truncate">{categoryName(x.categoryId)}</span>
                        </span>
                        <span className="text-right tabular-nums">
                          {money(Math.round(x.monthly.reduce((s, v) => s + v, 0) / Math.max(1, x.monthly.length)))}
                          <span className="block text-xs text-muted-foreground">{t("reports.average")}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      ) : null}
    </>
  );
}
