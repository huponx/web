import { Card, CardContent, CardHeader, CardTitle, MonthStepper, PageTitle, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@huponx/ui-kit";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BarChart } from "../components/BarChart";
import type { Bar, Detail } from "../components/BarChart";
import { Gate } from "../components/Gate";
import { MONTHS_BACK, useEvn } from "../context";
import { eachDay, lastMonths, monthEnd, monthOf, monthStart } from "../lib/dates";
import { formatDay, formatKwh, formatMonth, shortDay, shortMonth } from "../lib/format";
import { gaps, monthAverage, monthTotals } from "../lib/usage";
import type { Day } from "../lib/usage";

/** A bar per month (the last 12) and, for the month chosen, a line for each of its days. */
export function Months() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle description={t("evn.months.hint")}>{t("nav.months")}</PageTitle>
      <Gate>
        <Body />
      </Gate>
    </>
  );
}

function Body() {
  const { t } = useTranslation();
  const { days = [], lang, today: now } = useEvn();
  const today = now();
  const current = monthOf(today);
  const months = lastMonths(current, MONTHS_BACK + 1);
  const [month, setMonth] = useState(current);
  const totals = monthTotals(days, months);
  const bars: Bar[] = totals.map((m) => {
    const avg = monthAverage(days, m.month);
    const title =
      m.readings === 0
        ? t("evn.months.barNone", { month: formatMonth(m.month, lang) })
        : avg === undefined
          ? t("evn.months.bar", { month: formatMonth(m.month, lang), value: formatKwh(m.kwh, lang) })
          : t("evn.months.barAvg", { month: formatMonth(m.month, lang), value: formatKwh(m.kwh, lang), avg: formatKwh(avg, lang) });
    const details: Detail[] =
      m.readings === 0
        ? [{ text: t("evn.months.noReading"), tone: "none" }]
        : [
            { text: t("evn.chart.total"), value: t("evn.kwh", { value: formatKwh(m.kwh, lang) }), tone: "bar" },
            ...(avg === undefined ? [] : [{ text: t("evn.chart.avgPerDay"), value: t("evn.kwh", { value: formatKwh(avg, lang) }), tone: "line" as const }]),
          ];
    return { key: m.month, value: m.readings > 0 ? m.kwh : undefined, line: m.readings > 0 ? avg : undefined, title, label: shortMonth(m.month, lang), heading: formatMonth(m.month, lang), details };
  });
  const picked = totals.find((m) => m.month === month);
  const last = monthEnd(month) < today ? monthEnd(month) : today;
  const byDate = new Map<string, Day>(days.map((d) => [d.date, d]));
  const g = gaps(days, monthStart(month), last);
  const missing = new Set(g.missing);
  const catchUp = new Set(g.catchUp);
  const rows = eachDay(monthStart(month), last);
  // the days of the month as a chart: the kWh of each day with the average of EVN over them (same unit, same scale)
  const dayBars: Bar[] = rows.map((date) => {
    const d = byDate.get(date);
    const day = formatDay(date, lang, { day: "numeric", month: "short" });
    const details: Detail[] = !d
      ? [{ text: t("evn.months.noReading"), tone: "none" }]
      : [
          { text: t("evn.chart.consumption"), value: t("evn.kwh", { value: formatKwh(d.kwh, lang) }), tone: catchUp.has(date) ? "catchUp" : "bar" },
          ...(d.average === undefined ? [] : [{ text: t("evn.chart.evnAverage"), value: t("evn.kwh", { value: formatKwh(d.average, lang) }), tone: "line" as const }]),
          ...(catchUp.has(date) ? [{ text: t("evn.legendCatchUp"), tone: "catchUp" as const }] : []),
        ];
    return {
      key: date,
      value: d?.kwh,
      line: d?.average,
      tone: catchUp.has(date) ? "catchUp" : "normal",
      label: shortDay(date, lang),
      heading: formatDay(date, lang, { weekday: "long", day: "numeric", month: "long" }),
      details,
      title: !d ? t("evn.months.dayNone", { day }) : d.average === undefined ? t("evn.months.day", { day, value: formatKwh(d.kwh, lang) }) : t("evn.months.dayAvg", { day, value: formatKwh(d.kwh, lang), avg: formatKwh(d.average, lang) }),
    };
  });
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.months.chartTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BarChart
            locale={lang}
            bars={bars}
            ariaLabel={t("evn.months.chartLabel")}
            first={formatMonth(months[0]!, lang, { month: "short", year: "2-digit" })}
            last={formatMonth(current, lang, { month: "short", year: "2-digit" })}
            unit={t("evn.unit")}
            legend={{ bars: t("evn.months.legendMonth"), line: t("evn.months.legendAveragePerDay"), none: t("evn.legendNone") }}
            lineAxis
            selected={month}
            onSelect={setMonth}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>{t("evn.months.daysOf", { month: formatMonth(month, lang) })}</CardTitle>
          <MonthStepper value={month} onChange={setMonth} min={months[0]} max={current} locale={lang} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {dayBars.length > 0 ? (
            <BarChart
              locale={lang}
              bars={dayBars}
              ariaLabel={t("evn.months.dayChartLabel", { month: formatMonth(month, lang) })}
              first={formatDay(rows[0]!, lang, { day: "numeric", month: "short" })}
              last={formatDay(rows[rows.length - 1]!, lang, { day: "numeric", month: "short" })}
              unit={t("evn.unit")}
              legend={{ bars: t("evn.months.legendKwh"), line: t("evn.months.legendAverage"), catchUp: t("evn.legendCatchUp"), none: t("evn.legendNone") }}
            />
          ) : null}
          <p className="text-sm text-muted-foreground" data-testid="month-total">
            {picked && picked.readings > 0 ? t("evn.months.total", { value: formatKwh(picked.kwh, lang), count: picked.readings }) : t("evn.months.noReadings")}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("evn.months.date")}</TableHead>
                <TableHead className="text-right">{t("evn.months.kwh")}</TableHead>
                <TableHead className="text-right">{t("evn.months.average")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((date) => {
                const d = byDate.get(date);
                return (
                  <TableRow key={date} data-testid={`day-${date}`}>
                    <TableCell>
                      <time dateTime={date}>{formatDay(date, lang, { weekday: "short", day: "numeric", month: "short" })}</time>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {d ? formatKwh(d.kwh, lang) : <span className="text-muted-foreground">{missing.has(date) ? t("evn.months.noReading") : "—"}</span>}
                      {catchUp.has(date) ? <span className="block text-xs text-amber-600 dark:text-amber-400">{t("evn.months.catchUp")}</span> : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{d?.average !== undefined ? formatKwh(d.average, lang) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {g.missing.length > 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="catch-up-note">
              {t("evn.catchUpNote")}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
