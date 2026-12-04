import { Amount, Badge, CategoryIcon, formatDate } from "@huponx/ui-kit";
import { CreditCard } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useFinanceContext } from "../context";
import type { CardDue } from "../finance";

/** The next payment of a card with a payment due day: what it owes apart from its installments. */
export function CardDueLine({ due }: { due: CardDue }) {
  const { t, i18n } = useTranslation();
  const { workspace } = useFinanceContext();
  return (
    <div className="flex items-start gap-3 py-2.5" data-testid="card-due-line">
      <CategoryIcon icon={CreditCard} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link to={`/w/${workspace.id}/accounts/${due.accountId}`} className="break-words text-sm font-medium hover:underline">
          {t("dashboard.upcomingCard", { card: due.accountName })}
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="secondary">{t("dashboard.upcomingCardBadge")}</Badge>
          {due.overdue ? <Badge variant="warning">{t("dashboard.upcomingDebtOverdue")}</Badge> : null}
          {due.estimated ? <Badge variant="outline">{t("dashboard.upcomingCardEstimated")}</Badge> : null}
        </div>
        {due.statementOn ? <span className="text-xs text-muted-foreground">{t("dashboard.upcomingCardStatement", { date: formatDate(due.statementOn, i18n.resolvedLanguage) })}</span> : null}
        <span className="text-xs text-muted-foreground">{t("dashboard.upcomingDue", { date: formatDate(due.dueOn, i18n.resolvedLanguage) })}</span>
      </div>
      <Amount minor={due.regularOwed} currency={due.currency} kind="out" className="shrink-0 self-start text-sm font-semibold" />
    </div>
  );
}
