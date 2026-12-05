import { Amount, cn, formatCompactMoneyWithCurrency, formatMoney } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import type { DayTotal } from "../lib/dayTotals";

/** The money in and out of one day, beside its heading: short on a phone, whole from `sm` up. */
export function DayTotals({ totals, planned }: { totals: DayTotal[]; planned?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  if (totals.length === 0) return null;
  const parts = totals.flatMap((m) => [
    ...(m.in ? [{ key: `${m.currency}-in`, kind: "in" as const, minor: m.in, currency: m.currency }] : []),
    ...(m.out ? [{ key: `${m.currency}-out`, kind: "out" as const, minor: m.out, currency: m.currency }] : []),
  ]);
  const label = parts.map((p) => t(p.kind === "in" ? "transactions.dayIncome" : "transactions.dayExpense", { amount: formatMoney(p.minor, p.currency, lang) })).join(", ");
  return (
    <span role="group" aria-label={label} data-testid="day-totals" className={cn("flex shrink-0 items-baseline gap-1.5 text-xs font-medium", planned && "opacity-70")}>
      {parts.map((p, i) => (
        <span key={p.key} className="flex items-baseline gap-1.5">
          {i > 0 ? (
            <span aria-hidden="true" className="text-muted-foreground">
              ·
            </span>
          ) : null}
          <span aria-hidden="true" className="sm:hidden">
            <span className={p.kind === "in" ? "text-success-ink" : "text-destructive"}>
              {p.kind === "in" ? "+" : "−"}
              {formatCompactMoneyWithCurrency(p.minor, p.currency, lang)}
            </span>
          </span>
          <Amount minor={p.minor} currency={p.currency} kind={p.kind} className="hidden sm:inline" />
        </span>
      ))}
    </span>
  );
}
