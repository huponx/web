import { Badge, DataTable, formatDate, useNarrow } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { DebtPeriod } from "../finance";

export const debtPeriodVariant = (p: DebtPeriod) => (p.overdue ? "destructive" : p.status === "done" ? "success" : p.status === "cancelled" ? "outline" : p.status === "partially_paid" || p.due ? "warning" : "secondary");

/** What is still to pay of a period: a partly paid one lost the principal paid, a done or cancelled one owes nothing. */
export const periodLeft = (p: DebtPeriod): number => (p.status === "done" || p.status === "cancelled" ? 0 : p.status === "partially_paid" ? Math.max(0, p.amountDue - p.paidPrincipal) : p.amountDue);

/** The status of a period, and the derived Due / Overdue flag next to it. */
export function DebtPeriodBadges({ p }: { p: DebtPeriod }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Badge variant={debtPeriodVariant(p)}>{t(`debts.schedule.status.${p.status}`)}</Badge>
      {p.overdue ? <Badge variant="destructive">{t("debts.schedule.status.overdue")}</Badge> : p.due ? <Badge variant="warning">{t("debts.schedule.status.due")}</Badge> : null}
      {p.historical ? <Badge variant="outline">{t("debts.schedule.status.historical")}</Badge> : null}
    </span>
  );
}

/**
 * The periods of a loan: a table, or a card per period on a phone. `detail` is the schedule of a debt (the amount left and the
 * status of every period); without it, the preview of a schedule that is not saved yet. The periods paid before the app are dimmed.
 */
export function SchedulePeriods({ periods, currency, detail, testId }: { periods: DebtPeriod[]; currency: string; detail?: boolean; testId: string }) {
  const { t, i18n } = useTranslation();
  const { money } = useFinanceContext();
  const narrow = useNarrow();
  const lang = i18n.resolvedLanguage;
  const dim = (p: DebtPeriod) => (p.historical ? "opacity-60" : undefined);
  if (narrow) {
    return (
      // a phone has no room for a table: one card per period, the amount at the right
      <ul className="flex flex-col gap-2" data-testid={`${testId}-list`}>
        {periods.length === 0 ? <li className="py-6 text-center text-sm text-muted-foreground">{t("debts.schedule.empty")}</li> : null}
        {periods.map((p) => (
          <li key={p.seq} className={`ui-glass flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-(--shadow-card) ${dim(p) ?? ""}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm">
                  <span className="font-semibold">#{p.seq}</span> · {formatDate(p.dueOn, lang)}
                </span>
                {detail ? <DebtPeriodBadges p={p} /> : p.historical ? <Badge variant="outline">{t("debts.schedule.status.historical")}</Badge> : null}
              </div>
              <span className="font-medium tabular-nums">{money(detail ? periodLeft(p) : p.amountDue, currency)}</span>
            </div>
            <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {[
                [t("debts.principal"), p.principal],
                [t("debts.interest"), p.interest],
                [t("debts.fee"), p.fee],
              ]
                .filter(([, v]) => (v as number) > 0)
                .map(([label, v]) => (
                  <span key={label as string}>{`${label as string} ${money(v as number, currency)}`}</span>
                ))}
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className={detail ? undefined : "max-h-80 overflow-y-auto"} data-testid={`${testId}-table`}>
      <DataTable
        empty={t("debts.schedule.empty")}
        rows={periods}
        rowKey={(p) => String(p.seq)}
        columns={[
          {
            header: "#",
            cell: (p) => (
              <div className={dim(p)}>
                <span className="font-medium">{p.seq}</span> · {formatDate(p.dueOn, lang)}
              </div>
            ),
          },
          { header: t("debts.principal"), className: "text-right", cell: (p) => <span className={dim(p)}>{money(p.principal, currency)}</span> },
          { header: t("debts.interest"), className: "text-right", cell: (p) => <span className={dim(p)}>{money(p.interest, currency)}</span> },
          { header: t("debts.fee"), className: "text-right", cell: (p) => <span className={dim(p)}>{money(p.fee, currency)}</span> },
          ...(detail
            ? [
                { header: t("debts.schedule.left"), className: "text-right font-medium", cell: (p: DebtPeriod) => <span className={dim(p)}>{money(periodLeft(p), currency)}</span> },
                { header: t("debts.schedule.statusLabel"), cell: (p: DebtPeriod) => <DebtPeriodBadges p={p} /> },
              ]
            : [{ header: t("debts.totalLabel"), className: "text-right font-medium", cell: (p: DebtPeriod) => <span className={dim(p)}>{money(p.amountDue, currency)}</span> }]),
        ]}
      />
    </div>
  );
}
