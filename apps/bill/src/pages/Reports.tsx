import {
  Amount,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CategoryIcon,
  DataTable,
  ErrorAlert,
  formatCompactMoney,
  lineClasses,
  LineChart,
  Loading,
  MonthStepper,
  PageTitle,
  RankedBars,
  StickyBar,
  ToggleGroup,
  ToggleGroupItem,
  useLoad,
} from "@huponx/ui-kit";
import type { LineSeries } from "@huponx/ui-kit";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Direction } from "../billApi";
import { SideTotals } from "../components/SideTotals";
import { useBill } from "../context";

const TRENDS = [3, 6, 12];

/** Paid and unpaid, by category, recurring or one-time, the trend and by member: every figure of one currency at a time, and the discounts apart. */
export function Reports() {
  const { t } = useTranslation();
  const { api, month, setMonth, lang, tick, money, categoryName, categoryOf, memberName, family, currency: home } = useBill();
  const [trendMonths, setTrendMonths] = useState(6);
  const [side, setSide] = useState<Direction>("payable");
  const [picked, setPicked] = useState("");
  const r = useLoad(() => api.report(month, trendMonths), [api, month, trendMonths, tick]);
  const d = r.data;
  const currencies = useMemo(() => {
    if (!d) return [];
    const all = [...d.payable, ...d.receivable]
      .map((s) => s.currency)
      .concat(
        d.byCategory.map((c) => c.currency),
        d.trend.map((c) => c.currency),
        d.byMember.map((c) => c.currency),
        d.byKind.map((c) => c.currency),
      );
    return [...new Set(all)].sort();
  }, [d]);
  // the currency of the workspace first: the one the person uses most
  const currency = currencies.includes(picked) ? picked : currencies.includes(home) ? home : (currencies[0] ?? "");
  const monthLabel = (m: string) => new Intl.DateTimeFormat(lang, { month: "short", year: "numeric" }).format(new Date(`${m}-01T00:00:00`));
  const compact = (minor: number) => formatCompactMoney(minor, currency || "VND", lang);
  const share = (amount: number, total: number) => (total ? (amount / total) * 100 : 0);
  const nothing = <p className="text-sm text-muted-foreground">{t("reports.nothing")}</p>;

  const trend = useMemo(() => {
    if (!d) return { months: [] as string[], series: [] as LineSeries[] };
    const months = [...new Set(d.trend.filter((x) => x.currency === currency).map((x) => x.month))].sort();
    const at = (dir: Direction, key: "total" | "paid") => months.map((m) => d.trend.find((x) => x.currency === currency && x.month === m && x.direction === dir)?.[key] ?? 0);
    const series: LineSeries[] = [
      { id: "payable-total", label: t("reports.payableTotal"), values: at("payable", "total"), ...lineClasses({ colour: "red" }) },
      { id: "payable-paid", label: t("reports.payablePaid"), values: at("payable", "paid"), ...lineClasses({ colour: "orange" }), dash: "6 3" },
      { id: "receivable-total", label: t("reports.receivableTotal"), values: at("receivable", "total"), ...lineClasses({ colour: "emerald" }) },
      { id: "receivable-paid", label: t("reports.receivablePaid"), values: at("receivable", "paid"), ...lineClasses({ colour: "teal" }), dash: "6 3" },
    ];
    return { months, series: series.filter((s) => s.values.some((v) => v > 0)) };
  }, [d, currency, t]);

  const cats = (d?.byCategory ?? []).filter((x) => x.currency === currency && x.direction === side).sort((a, b) => b.total - a.total);
  const catTotal = cats.reduce((s, x) => s + x.total, 0);
  const members = (d?.byMember ?? []).filter((x) => x.currency === currency && x.direction === side).sort((a, b) => b.total - a.total);
  const memberTotal = members.reduce((s, x) => s + x.total, 0);
  const kinds = (d?.byKind ?? []).filter((x) => x.currency === currency && x.direction === side);
  const kindTotal = kinds.reduce((s, x) => s + x.total, 0);
  const discounts = d?.discounts ?? [];
  return (
    <>
      <PageTitle>{t("nav.reports")}</PageTitle>
      <StickyBar className="flex flex-wrap items-center gap-2">
        <MonthStepper value={month} onChange={setMonth} locale={lang} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
        <ToggleGroup type="single" value={String(trendMonths)} onValueChange={(v) => v && setTrendMonths(Number(v))} aria-label={t("reports.range")} className="w-full sm:w-auto">
          {TRENDS.map((n) => (
            <ToggleGroupItem key={n} value={String(n)} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t("reports.months", { count: n })}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {currencies.length > 1 ? (
          <ToggleGroup type="single" value={currency} onValueChange={(v) => v && setPicked(v)} aria-label={t("reports.currency")} className="w-full sm:w-auto">
            {currencies.map((c) => (
              <ToggleGroupItem key={c} value={c} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
                {c}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <ToggleGroup type="single" value={side} onValueChange={(v) => v && setSide(v as Direction)} aria-label={t("reports.side")} className="w-full sm:w-auto">
          {(["payable", "receivable"] as const).map((x) => (
            <ToggleGroupItem key={x} value={x} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
              {t(`direction.${x}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </StickyBar>
      {r.loading ? <Loading /> : <ErrorAlert error={r.error} />}
      {d ? (
        <>
          <p className="text-xs text-muted-foreground">{t("reports.perCurrency")}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("overview.payable")}</CardTitle>
              </CardHeader>
              <CardContent>
                <SideTotals side={d.payable.filter((s) => s.currency === currency)} direction="payable" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("overview.receivable")}</CardTitle>
              </CardHeader>
              <CardContent>
                <SideTotals side={d.receivable.filter((s) => s.currency === currency)} direction="receivable" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("reports.byCategory")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedBars
                  empty={nothing}
                  items={cats.map((x) => ({
                    id: x.financeCategoryId || "other",
                    label: x.financeCategoryId ? categoryName(x.financeCategoryId) : t("reports.other"),
                    icon: <CategoryIcon category={categoryOf(x.financeCategoryId)} />,
                    amount: money(x.total, currency),
                    note: `(${Math.round(share(x.total, catTotal))}%)`,
                    share: share(x.total, catTotal),
                  }))}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("reports.byKind")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RankedBars empty={nothing} items={kinds.map((x) => ({ id: x.kind, label: t(`reports.kind.${x.kind}`), amount: money(x.total, currency), note: `(${Math.round(share(x.total, kindTotal))}%)`, share: share(x.total, kindTotal) }))} />
              </CardContent>
            </Card>
            {family ? (
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>{t("reports.byMember")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <RankedBars empty={nothing} items={members.map((x) => ({ id: x.userId, label: memberName(x.userId), amount: money(x.total, currency), note: `(${Math.round(share(x.total, memberTotal))}%)`, share: share(x.total, memberTotal) }))} />
                </CardContent>
              </Card>
            ) : null}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t("reports.trend")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {trend.series.length === 0 ? nothing : <LineChart labels={trend.months.map(monthLabel)} series={trend.series} compact={compact} format={(v) => money(v, currency)} ariaLabel={t("reports.trend")} />}
            </CardContent>
          </Card>
          <Card data-testid="discounts">
            <CardHeader>
              <CardTitle>{t("reports.discounts")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("reports.discountsHint")}</p>
            </CardHeader>
            <CardContent>
              <DataTable
                rows={discounts}
                rowKey={(x) => `${x.direction}-${x.currency}`}
                empty={t("reports.noDiscounts")}
                columns={[
                  { header: t("bills.direction"), cell: (x) => t(`direction.${x.direction}`) },
                  { header: t("form.currency"), cell: (x) => x.currency },
                  { header: t("reports.discountTotal"), className: "text-right", cell: (x) => <Amount minor={x.discount} currency={x.currency} /> },
                ]}
              />
            </CardContent>
          </Card>
        </>
      ) : null}
    </>
  );
}
