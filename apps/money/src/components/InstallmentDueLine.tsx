import { Amount, Badge, CategoryIcon, formatDate } from "@huponx/ui-kit";
import { CalendarClock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useFinanceContext } from "../context";
import type { InstallmentDue } from "../finance";

/** The next open period of an installment plan on the dashboard. It is paid by a transfer on the page of the plan, so there is no pay button. */
export function InstallmentDueLine({ due }: { due: InstallmentDue }) {
  const { t, i18n } = useTranslation();
  const { workspace } = useFinanceContext();
  return (
    <div className="flex items-start gap-3 py-2.5" data-testid="installment-due-line">
      <CategoryIcon icon={CalendarClock} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link to={`/w/${workspace.id}/installments/${due.planId}`} className="break-words text-sm font-medium hover:underline">
          {t("dashboard.upcomingInstallmentName", { plan: due.planName, card: due.accountName })}
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="secondary">{t("dashboard.upcomingInstallment")}</Badge>
          {due.overdue ? <Badge variant="warning">{t("dashboard.upcomingDebtOverdue")}</Badge> : null}
        </div>
        <span className="text-xs text-muted-foreground">{t("dashboard.upcomingInstallmentPeriod", { period: due.period })}</span>
        <span className="text-xs text-muted-foreground">{t("dashboard.upcomingDue", { date: formatDate(due.dueOn, i18n.resolvedLanguage) })}</span>
      </div>
      <Amount minor={due.remaining} currency={due.currency} kind="out" className="shrink-0 self-start text-sm font-semibold" />
    </div>
  );
}
