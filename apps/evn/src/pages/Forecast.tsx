import { Badge, Card, CardContent, CardHeader, CardTitle, PageTitle, SelectField, StatCard, StatGrid } from "@huponx/ui-kit";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Gate } from "../components/Gate";
import { useEvn } from "../context";
import { monthOf, shiftMonth } from "../lib/dates";
import { formatDay, formatKwh, formatMonth, formatVnd } from "../lib/format";
import type { Method } from "../lib/usage";
import { project, projectedAlerts, sumRange } from "../lib/usage";
import { monthCost } from "../lib/tariff";

/** Where the month is heading: kWh so far, kWh at its end by the method chosen, the bill by tiers and VAT, and the invoice of last month against what the tariff says. */
export function Forecast() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle description={t("evn.forecast.hint")}>{t("nav.forecast")}</PageTitle>
      <Gate>
        <Body />
      </Gate>
    </>
  );
}

function Body() {
  const { t } = useTranslation();
  const { days = [], lang, today: now, settings, invoices, workspace } = useEvn();
  const [chosen, setChosen] = useState<Method>();
  const method = chosen ?? settings.forecast;
  const today = now();
  const month = monthOf(today);
  const p = project(days, today, method, month);
  const { tariff } = settings;
  const cost = p ? monthCost(p.projected, tariff) : undefined;

  const lastMonth = shiftMonth(month, -1);
  const invoice = invoices.filter((i) => i.period === lastMonth).at(-1);
  const lastKwh = sumRange(days, `${lastMonth}-01`, `${lastMonth}-31`);
  const lastCost = monthCost(lastKwh, tariff).total;
  const thresholds = settings.alerts?.monthKwh ?? [];
  const alerts = p && thresholds.length > 0 ? projectedAlerts(thresholds, p.projected) : undefined;
  const kwh = (v: number) => t("evn.kwh", { value: formatKwh(v, lang) });
  const rangeOf = (from: number, to?: number) => (to === undefined ? t("evn.forecast.tierLast", { from: formatKwh(from, lang) }) : t("evn.forecast.tierRange", { from: formatKwh(from, lang), to: formatKwh(to, lang) }));

  return (
    <>
      <SelectField
        label={t("evn.forecast.method")}
        value={method}
        onValueChange={(v) => setChosen(v as Method)}
        options={[
          { value: "month", label: t("evn.forecast.methodMonth") },
          { value: "week", label: t("evn.forecast.methodWeek") },
        ]}
      />
      {p && cost ? (
        <>
          <StatGrid columns={3}>
            <StatCard label={t("evn.forecast.monthToDate")}>{kwh(p.monthToDate)}</StatCard>
            <StatCard label={t("evn.forecast.projected")}>{kwh(p.projected)}</StatCard>
            <StatCard label={t("evn.forecast.estimate")}>{formatVnd(cost.total, lang)}</StatCard>
          </StatGrid>
          <p className="text-sm text-muted-foreground" data-testid="forecast-basis">
            {t("evn.forecast.basis", { perDay: formatKwh(p.perDay, lang), count: p.remaining, last: formatDay(p.lastDate, lang) })}
            {method === "month" && p.method === "week" ? ` ${t("evn.forecast.fellBack")}` : ""}
          </p>
          {alerts ? (
            <p className="text-sm text-muted-foreground" data-testid="forecast-alerts">
              {alerts.passed.length > 0 ? t("evn.forecast.alertsPass", { list: alerts.passed.map((x) => formatKwh(x, lang)).join(", ") }) : t("evn.forecast.alertsNone")}
            </p>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>{t("evn.forecast.costTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <ul className="flex flex-col divide-y" data-testid="tiers">
                {cost.parts
                  .filter((part) => part.kwh > 0)
                  .map((part) => (
                    <li key={part.from} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span>{rangeOf(part.from, part.to)}</span>
                        <span className="text-xs text-muted-foreground">{t("evn.forecast.tierDetail", { kwh: formatKwh(part.kwh, lang), price: formatVnd(part.price, lang) })}</span>
                      </span>
                      <span className="tabular-nums">{formatVnd(part.cost, lang)}</span>
                    </li>
                  ))}
              </ul>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                <dt className="text-muted-foreground">{t("evn.forecast.energy")}</dt>
                <dd className="tabular-nums" data-testid="cost-energy">
                  {formatVnd(cost.energy, lang)}
                </dd>
                <dt className="text-muted-foreground">{t("evn.forecast.vat", { percent: Math.round(tariff.vat * 10000) / 100 })}</dt>
                <dd className="tabular-nums" data-testid="cost-vat">
                  {formatVnd(cost.vat, lang)}
                </dd>
                <dt className="font-semibold">{t("evn.forecast.total")}</dt>
                <dd className="font-semibold tabular-nums" data-testid="cost-total">
                  {formatVnd(cost.total, lang)}
                </dd>
              </dl>
              <Link to={`/w/${workspace.id}/settings`} className="text-primary underline-offset-4 hover:underline">
                {t("evn.forecast.tariffLink")}
              </Link>
            </CardContent>
          </Card>
        </>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-forecast">
          {t("evn.forecast.none")}
        </p>
      )}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <CardTitle>{t("evn.forecast.invoiceTitle", { month: formatMonth(lastMonth, lang) })}</CardTitle>
          {invoice ? (
            <Badge variant={invoice.paid ? "success" : "warning"} data-testid="invoice-status">
              {invoice.paid ? t("evn.forecast.paid") : t("evn.forecast.unpaid")}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent data-testid="invoice-compare">
          {invoice ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("evn.forecast.invoiceAmount")}</dt>
              <dd className="tabular-nums" data-testid="invoice-amount">
                {formatVnd(invoice.amountMinor, lang)}
              </dd>
              <dt className="text-muted-foreground">{t("evn.forecast.invoiceEstimate", { kwh: formatKwh(lastKwh, lang) })}</dt>
              <dd className="tabular-nums" data-testid="invoice-estimate">
                {formatVnd(lastCost, lang)}
              </dd>
              <dt className="font-semibold">{t("evn.forecast.invoiceDiff")}</dt>
              <dd className="font-semibold tabular-nums" data-testid="invoice-diff">
                {invoice.amountMinor - lastCost > 0 ? "+" : ""}
                {formatVnd(invoice.amountMinor - lastCost, lang)}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">{t("evn.forecast.noInvoice", { month: formatMonth(lastMonth, lang) })}</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
