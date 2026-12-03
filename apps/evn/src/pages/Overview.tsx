import { Card, CardContent, CardHeader, CardTitle, PageTitle, StatCard, StatGrid } from "@huponx/ui-kit";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BarChart } from "../components/BarChart";
import { YearCompareChart } from "../components/YearCompareChart";
import type { Bar, Detail } from "../components/BarChart";
import { Gate } from "../components/Gate";
import { useEvn } from "../context";
import { addDays, dayOfMonth, eachDay, monthOf, monthStart, shiftMonth } from "../lib/dates";
import { formatDay, formatKwh, formatMonth, shortDay } from "../lib/format";
import { gaps, kwhOn, nextAlert, sumRange, yearComparison } from "../lib/usage";
import type { Day } from "../lib/usage";

const WINDOW = 30;

/** The consumption of today and yesterday, of the month so far against the last one, the last 30 days as bars, and the days EVN did not read. */
export function Overview() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle description={t("evn.overview.hint")}>{t("nav.overview")}</PageTitle>
      <Gate>
        <Body />
      </Gate>
    </>
  );
}

function Body() {
  const { t } = useTranslation();
  const { days = [], months, lang, today: now, settings } = useEvn();
  const today = now();
  const yesterday = addDays(today, -1);
  const month = monthOf(today);
  const kwh = (v: number | undefined) => (v === undefined ? t("evn.noReading") : t("evn.kwh", { value: formatKwh(v, lang) }));

  // the month so far ends with the last reading (EVN is a day late), and last month is taken up to the same day
  const inMonth = days.filter((d) => monthOf(d.date) === month && d.date <= today);
  const lastDate = inMonth[inMonth.length - 1]?.date;
  const cut = lastDate ? dayOfMonth(lastDate) : 0;
  const soFar = lastDate ? sumRange(days, monthStart(month), lastDate) : 0;
  const lastMonth = shiftMonth(month, -1);
  const lastSame = cut > 0 ? sumRange(days, monthStart(lastMonth), `${lastMonth}-${String(cut).padStart(2, "0")}`) : 0;

  const thresholds = settings.alerts?.monthKwh ?? [];
  const next = lastDate && thresholds.length > 0 ? nextAlert(thresholds, soFar) : undefined;
  const alertLine = !lastDate || thresholds.length === 0 ? undefined : next ? t("evn.overview.alertNext", { at: formatKwh(next.at, lang), left: formatKwh(next.left, lang) }) : t("evn.overview.alertsPassed");

  const pairs = yearComparison(months, month);
  const from = addDays(today, -(WINDOW - 1));
  const g = gaps(days, from, today);
  const byDate = new Map<string, Day>(days.map((d) => [d.date, d]));
  const catchUp = new Set(g.catchUp);
  const bars: Bar[] = eachDay(from, today).map((date) => {
    const v = byDate.get(date)?.kwh;
    const label = formatDay(date, lang);
    const details: Detail[] =
      v === undefined
        ? [{ text: t("evn.months.noReading"), tone: "none" }]
        : [{ text: t("evn.chart.consumption"), value: t("evn.kwh", { value: formatKwh(v, lang) }), tone: catchUp.has(date) ? "catchUp" : "bar" }, ...(catchUp.has(date) ? [{ text: t("evn.legendCatchUp"), tone: "catchUp" as const }] : [])];
    return {
      key: date,
      value: v,
      tone: catchUp.has(date) ? "catchUp" : "normal",
      label: shortDay(date, lang),
      heading: formatDay(date, lang, { weekday: "long", day: "numeric", month: "long" }),
      details,
      title: v === undefined ? t("evn.overview.barNone", { date: label }) : t("evn.overview.bar", { date: label, value: formatKwh(v, lang) }),
    };
  });

  return (
    <>
      <StatGrid columns={3}>
        <StatCard label={t("evn.overview.today")}>{kwh(kwhOn(days, today))}</StatCard>
        <StatCard label={t("evn.overview.yesterday")}>{kwh(kwhOn(days, yesterday))}</StatCard>
        <StatCard label={t("evn.overview.monthSoFar")}>
          {kwh(lastDate ? soFar : undefined)}
          {alertLine ? (
            <span className="block text-xs font-normal text-muted-foreground" data-testid="alert-line">
              {alertLine}
            </span>
          ) : null}
        </StatCard>
        <StatCard label={t("evn.overview.lastMonthSame")}>{kwh(cut > 0 ? lastSame : undefined)}</StatCard>
        <StatCard label={t("evn.overview.avgPerDay")}>{kwh(cut > 0 ? soFar / cut : undefined)}</StatCard>
      </StatGrid>
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.overview.last30")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BarChart
            locale={lang}
            bars={bars}
            ariaLabel={t("evn.overview.chartLabel")}
            first={formatDay(from, lang)}
            last={formatDay(today, lang)}
            unit={t("evn.unit")}
            legend={{ bars: t("evn.months.legendKwh"), catchUp: t("evn.legendCatchUp"), none: t("evn.legendNone") }}
          />
        </CardContent>
      </Card>
      {pairs.length > 0 ? (
        <Card data-testid="year-compare">
          <CardHeader>
            <CardTitle>{t("evn.overview.compareTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <YearCompareChart
              pairs={pairs}
              locale={lang}
              monthName={(m) => formatMonth(m, lang)}
              monthLabel={(m) => String(Number(m.slice(5)))}
              formatKwh={(v) => formatKwh(v, lang)}
              labels={{
                unit: t("evn.unit"),
                ariaLabel: t("evn.overview.compareLabel"),
                current: t("evn.overview.compareCurrent"),
                previous: t("evn.overview.comparePrevious"),
                difference: t("evn.overview.compareDifference"),
                noReading: t("evn.noReading"),
                title: (month, value, before) => t("evn.overview.compareBar", { month, value, before }),
              }}
            />
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.overview.missingTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {g.missing.length === 0 ? (
            <p className="text-muted-foreground" data-testid="no-missing">
              {t("evn.overview.missingNone")}
            </p>
          ) : (
            <>
              <ul className="flex flex-wrap gap-2" data-testid="missing-days">
                {g.missing.map((d) => (
                  <li key={d} className="rounded-md border bg-muted px-2 py-1 tabular-nums">
                    <time dateTime={d}>{formatDay(d, lang)}</time>
                  </li>
                ))}
              </ul>
              <p className="flex items-start gap-2 text-muted-foreground" data-testid="catch-up-note">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
                {t("evn.catchUpNote")}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
