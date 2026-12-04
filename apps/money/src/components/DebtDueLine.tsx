import { Badge, Button, CategoryIcon, formatDate, Amount } from "@huponx/ui-kit";
import { HandCoins, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useFinanceContext } from "../context";
import type { DebtDue } from "../finance";

/** The next payment of an open debt on the dashboard: a period of its loan, else its due date. "Pay" opens the payment of that period. */
export function DebtDueLine({ due, canWrite }: { due: DebtDue; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const { workspace } = useFinanceContext();
  const nav = useNavigate();
  // "5/240": the number before the slash is the period; a debt without a loan has none
  const seq = due.period.split("/")[0] ?? "";
  const to = `/w/${workspace.id}/debts/${due.debtId}`;
  return (
    <div className="flex items-start gap-3 py-2.5" data-testid="debt-due-line">
      <CategoryIcon icon={HandCoins} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link to={to} className="break-words text-sm font-medium hover:underline">
          {due.counterparty}
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <Badge variant="secondary">{due.kind === "lend" ? t("dashboard.upcomingDebtLend") : t("dashboard.upcomingDebtBorrow")}</Badge>
          {due.overdue ? <Badge variant="warning">{t("dashboard.upcomingDebtOverdue")}</Badge> : null}
        </div>
        {due.period ? <span className="text-xs text-muted-foreground">{t("dashboard.upcomingDebtPeriod", { period: due.period })}</span> : null}
        <span className="text-xs text-muted-foreground">{t("dashboard.upcomingDue", { date: formatDate(due.dueOn, i18n.resolvedLanguage) })}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 self-start">
        <Amount minor={due.amountDue} currency={due.currency} kind={due.kind === "lend" ? "in" : "out"} className="text-sm font-semibold" />
        {canWrite ? (
          <Button variant="outline" size="sm" onClick={() => nav(`${to}?pay=${/^\d+$/.test(seq) ? seq : ""}`)}>
            <Wallet aria-hidden="true" />
            <span className="max-sm:sr-only">{t("dashboard.upcomingDebtPay")}</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
