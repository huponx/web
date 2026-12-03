import { Button, Card, CardContent, CardHeader, CardTitle, ErrorAlert, Loading, MonthStepper, PageTitle, useLoad } from "@huponx/ui-kit";
import { CalendarDays, Plus, Repeat } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import type { Direction } from "../billApi";
import { ActivityLine } from "../components/ActivityLine";
import { BillForm } from "../components/BillForm";
import { BillLine } from "../components/BillLine";
import { ReviewList } from "../components/ReviewList";
import { SideTotals } from "../components/SideTotals";
import { useBill } from "../context";

/** What is to pay and to collect this month, what is due soon, what needs a decision, and what happened lately. */
export function Dashboard() {
  const { t } = useTranslation();
  const { api, workspace, month, setMonth, lang, tick, reload, canWrite, canTemplate, memberName } = useBill();
  const nav = useNavigate();
  const [creating, setCreating] = useState<Direction>();
  const o = useLoad(() => api.overview(month), [api, month, tick]);
  const reviews = useLoad(() => api.reviews(), [api, tick]);
  const activity = useLoad(() => api.activity(8), [api, tick]);
  const base = `/w/${workspace.id}`;
  const when = (iso: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <>
      <PageTitle actions={<MonthStepper value={month} onChange={setMonth} locale={lang} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />}>{t("nav.dashboard")}</PageTitle>
      {canWrite || canTemplate ? (
        // on a phone the "New bill" button of the top bar and the bottom bar do the same: these are for a wide screen
        <div className="flex flex-wrap gap-2 max-md:hidden" data-testid="quick-actions">
          {canWrite ? (
            <>
              <Button onClick={() => setCreating("payable")}>
                <Plus aria-hidden="true" />
                {t("dashboard.newPayable")}
              </Button>
              <Button variant="outline" onClick={() => setCreating("receivable")}>
                <Plus aria-hidden="true" />
                {t("dashboard.newReceivable")}
              </Button>
            </>
          ) : null}
          {canTemplate ? (
            <Button variant="outline" onClick={() => nav(`${base}/recurring`)}>
              <Repeat aria-hidden="true" />
              {t("dashboard.newRecurring")}
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => nav(`${base}/calendar`)}>
            <CalendarDays aria-hidden="true" />
            {t("nav.calendar")}
          </Button>
        </div>
      ) : null}
      <ErrorAlert error={reviews.error} />
      <ReviewList items={reviews.data ?? []} onChanged={reload} link />
      {o.loading ? <Loading /> : <ErrorAlert error={o.error} />}
      {o.data ? (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("overview.payable")}</CardTitle>
              </CardHeader>
              <CardContent>
                <SideTotals side={o.data.payable} direction="payable" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("overview.receivable")}</CardTitle>
              </CardHeader>
              <CardContent>
                <SideTotals side={o.data.receivable} direction="receivable" />
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>{t("dashboard.upcoming")}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y" data-testid="upcoming">
              {o.data.upcoming.length === 0 ? <p className="text-sm text-muted-foreground">{t("dashboard.nothingUpcoming")}</p> : o.data.upcoming.map((b) => <BillLine key={b.id} bill={b} />)}
              <div className="pt-3">
                <Link to={`${base}/bills`} className="text-sm text-primary underline-offset-4 hover:underline">
                  {t("dashboard.allBills")}
                </Link>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.activity")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorAlert error={activity.error} />
          {activity.data && activity.data.length === 0 ? <p className="text-sm text-muted-foreground">{t("dashboard.noActivity")}</p> : null}
          <ul className="divide-y" data-testid="activity">
            {(activity.data ?? []).map((a) => (
              <li key={a.id} className="flex flex-col gap-0.5 py-2 text-sm">
                <span>
                  <ActivityLine item={a} who={memberName(a.actorId)} base={base} />
                </span>
                <span className="text-xs text-muted-foreground">{a.at ? when(a.at) : ""}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      {creating ? (
        <BillForm
          initialDirection={creating}
          onClose={() => setCreating(undefined)}
          onDone={(b) => {
            reload();
            nav(`${base}/bills/${b.id}`);
          }}
        />
      ) : null}
    </>
  );
}
