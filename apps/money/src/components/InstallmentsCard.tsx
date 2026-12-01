import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ErrorAlert, formatDate, Progress, useLoad } from "@huponx/ui-kit";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useFinanceContext } from "../context";
import type { Account } from "../finance";
import { CreatePlanDialog } from "./InstallmentParts";

/** The installments of a credit card: what it owes in plans and in regular spending, and the active plans. */
export function InstallmentsCard({ account }: { account: Account }) {
  const { t, i18n } = useTranslation();
  const { api, tick, workspace, money, canWrite } = useFinanceContext();
  const [creating, setCreating] = useState(false);
  const list = useLoad(() => api.installmentPlans({ accountId: account.id, status: "active" }), [api, account.id, tick]);
  const o = list.data;
  const cur = account.currency;
  return (
    <Card data-testid="installments-card">
      {creating ? <CreatePlanDialog account={account} onClose={() => setCreating(false)} /> : null}
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{t("installments.title")}</CardTitle>
        {canWrite && account.canWrite && !account.archived ? (
          <Button size="sm" variant="outline" onClick={() => setCreating(true)} data-testid="new-plan">
            <Plus aria-hidden="true" />
            {t("installments.newPlan")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ErrorAlert error={list.error} />
        {o ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" data-testid="owed-breakdown">
            <dt className="text-muted-foreground">{t("installments.installmentOwed")}</dt>
            <dd className="text-right tabular-nums">{money(o.installmentOwed, cur)}</dd>
            <dt className="text-muted-foreground">{t("installments.regularOwed")}</dt>
            <dd className="text-right tabular-nums">{money(o.regularOwed, cur)}</dd>
            <dt className="font-medium">{t("installments.totalOwed")}</dt>
            <dd className="text-right font-medium tabular-nums">{money(o.totalOwed, cur)}</dd>
            {o.creditLimit > 0 ? (
              <>
                <dt className="text-muted-foreground">{t("installments.limit")}</dt>
                <dd className="text-right tabular-nums">{money(o.creditLimit, cur)}</dd>
                <dt className="text-muted-foreground">{t("installments.available")}</dt>
                <dd className="text-right tabular-nums">{money(o.available, cur)}</dd>
              </>
            ) : null}
            {o.futureCommitted > 0 ? (
              <>
                <dt className="text-muted-foreground">{t("installments.futureCommitted")}</dt>
                <dd className="text-right tabular-nums">{money(o.futureCommitted, cur)}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
        {o && o.plans.length === 0 ? <p className="text-sm text-muted-foreground">{t("installments.empty")}</p> : null}
        {o?.plans.map((p) => (
          <div key={p.id} className="flex flex-col gap-1.5 rounded-lg border p-3" data-testid="plan-row">
            <div className="flex items-center justify-between gap-2">
              <Link to={`/w/${workspace.id}/installments/${p.id}`} className="truncate text-sm font-medium hover:underline">
                {p.name}
              </Link>
              <span className="flex items-center gap-2">
                {p.overdueCount > 0 ? <Badge variant="destructive">{t("installments.status.overdue")}</Badge> : null}
                <span className="text-xs tabular-nums text-muted-foreground" data-testid="plan-progress">{`${p.progressDone}/${p.count}`}</span>
              </span>
            </div>
            <Progress value={p.count ? (p.progressDone / p.count) * 100 : 0} tone="success" aria-label={t("installments.progress")} className="h-1.5" />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{p.nextDueOn ? t("installments.nextDueOn", { date: formatDate(p.nextDueOn, i18n.resolvedLanguage), amount: money(p.nextDue, p.currency) }) : t("installments.noNextDue")}</span>
              <span>{t("installments.remainingLine", { amount: money(p.remainingPrincipal, p.currency) })}</span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
