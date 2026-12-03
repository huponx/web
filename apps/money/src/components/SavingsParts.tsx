import { Badge, formatDate, Progress } from "@huponx/ui-kit";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { SavingsGoal, SavingsPace } from "../finance";

export const paceVariant = (p: SavingsPace) => (p === "completed" ? "success" : p === "behind" ? "warning" : p === "overdue" ? "destructive" : "secondary");

/** The pace of a goal (no deadline, on track, behind plan, overdue, reached) and, when the accounts hold less than the goals claim, Underfunded. */
export function GoalBadges({ goal }: { goal: SavingsGoal }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {goal.archived ? <Badge>{t("savings.status.archived")}</Badge> : goal.status === "used" ? <Badge variant="success">{t("savings.status.used")}</Badge> : <Badge variant={paceVariant(goal.pace)}>{t(`savings.pace.${goal.pace}`)}</Badge>}
      {goal.underfunded ? (
        <Badge variant="destructive" className="gap-1" data-testid="underfunded">
          <TriangleAlert className="size-3.5" aria-hidden="true" />
          {t("savings.underfunded")}
        </Badge>
      ) : null}
    </span>
  );
}

/** The bar, the amounts and the deadline of a goal. */
export function GoalProgress({ goal }: { goal: SavingsGoal }) {
  const { t, i18n } = useTranslation();
  const { money } = useFinanceContext();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="tabular-nums">{t("savings.saved", { amount: money(goal.allocated, goal.currency), target: money(goal.target, goal.currency) })}</span>
        <span className="font-medium tabular-nums">{goal.percent}%</span>
      </div>
      <Progress value={Math.min(100, goal.percent)} tone={goal.pace === "completed" ? "success" : "primary"} aria-label={t("savings.progress")} className="h-2" />
      <span className="text-xs text-muted-foreground">{goal.targetDate ? t("savings.deadline", { date: formatDate(goal.targetDate, i18n.resolvedLanguage) }) : t("savings.noDeadline")}</span>
    </div>
  );
}
