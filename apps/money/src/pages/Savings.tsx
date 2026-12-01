import {
  Actions, Button, Card, CardContent, CardHeader, CardTitle, DataTable, DatePicker, ErrorAlert, Loading, MoneyField, PageTitle, PerCurrency, ResponsiveDialog, SelectField, StatCard, StatGrid,
  Tabs, TabsContent, TabsList, TabsTrigger, TextField, ToggleGroup, ToggleGroupItem, useAction, useLoad,
} from "@huponx/ui-kit";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AccessGrants, grantList } from "../components/AccessGrants";
import type { GrantLevel } from "../components/AccessGrants";
import { GoalBadges, GoalProgress } from "../components/SavingsParts";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { SavingsGoal, Visibility } from "../finance";

export const REMINDER_DAYS = Array.from({ length: 28 }, (_, i) => String(i + 1));

/** The form of a new goal: name, target, deadline, planned monthly amount, reminder day and (family) who sees it. */
function NewGoal({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload, currency, family, manager, members, userId, today } = useFinanceContext();
  const act = useAction();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [cur, setCur] = useState(currency);
  const [target, setTarget] = useState<number | null>(null);
  const [targetDate, setTargetDate] = useState("");
  const [monthly, setMonthly] = useState<number | null>(null);
  const [day, setDay] = useState("none");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [levels, setLevels] = useState<Record<string, GrantLevel>>({});
  const [key] = useState(newKey);
  const valid = name.trim() !== "" && !!target && target > 0;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !target) return;
    const r = await act.run(() =>
      api.createSavingsGoal({
        key, name: name.trim(), note: note.trim(), currency: cur, target, startDate: today(), targetDate, monthly: monthly ?? 0, reminderDay: day === "none" ? 0 : Number(day), visibility, grants: grantList(levels),
      }),
    );
    if (r) {
      reload();
      onClose();
    }
  }
  const vis: Visibility[] = ["private", "restricted", ...(manager ? (["shared"] as Visibility[]) : [])];
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("savings.new")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextField label={t("savings.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        <SelectField label={t("savings.currency")} value={cur} onValueChange={setCur} options={[...new Set([currency, "VND", "USD", "EUR", "JPY", "GBP", "SGD", "AUD"])].map((c) => ({ value: c, label: c }))} />
        <MoneyField label={t("savings.target")} value={target} onValueChange={setTarget} currency={cur} shorthand locale={i18n.resolvedLanguage} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("savings.targetDate")}</span>
          <DatePicker value={targetDate} onChange={setTargetDate} locale={i18n.resolvedLanguage} clearable aria-label={t("savings.targetDate")} />
        </div>
        <MoneyField label={t("savings.monthly")} value={monthly} onValueChange={setMonthly} currency={cur} shorthand locale={i18n.resolvedLanguage} />
        <SelectField
          label={t("savings.reminderDay")}
          hint={t("savings.reminderDayHint")}
          value={day}
          onValueChange={setDay}
          options={[{ value: "none", label: t("common.none") }, ...REMINDER_DAYS.map((d) => ({ value: d, label: d }))]}
        />
        <TextField label={t("savings.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        {family ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("savings.access")}</span>
            <ToggleGroup type="single" value={visibility} onValueChange={(v) => v && setVisibility(v as Visibility)} aria-label={t("savings.access")} className="self-start">
              {vis.map((v) => (
                <ToggleGroupItem key={v} value={v} className="h-8 w-auto px-3 text-sm">
                  {t(`savings.visibility.${v}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">{t(`savings.visibilityHint.${visibility}`)}</p>
            {visibility === "restricted" ? <AccessGrants members={members.filter((m) => m.userId !== userId)} levels={levels} onChange={setLevels} /> : null}
          </div>
        ) : null}
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!valid}>
            {t("common.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function GoalCard({ goal }: { goal: SavingsGoal }) {
  const { workspace } = useFinanceContext();
  return (
    <Card data-testid="goal-card">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/w/${workspace.id}/savings/${goal.id}`} className="truncate font-medium hover:underline">
            {goal.name}
          </Link>
          <GoalBadges goal={goal} />
        </div>
        <GoalProgress goal={goal} />
      </CardContent>
    </Card>
  );
}

const RANGES = [3, 6, 12];

/** Net set aside per month, the goals by pace and the savings rate (net set aside / income of the month). */
function Analytics() {
  const { t, i18n } = useTranslation();
  const { api, month, tick, money } = useFinanceContext();
  const [months, setMonths] = useState(6);
  const rep = useLoad(() => api.savingsReport(month, months), [api, month, months, tick]);
  if (rep.loading && !rep.data) return <Loading />;
  if (!rep.data) return <ErrorAlert error={rep.error} />;
  const r = rep.data;
  const rate = (net: number, income: number) => (income > 0 ? `${Math.round((net / income) * 100)}%` : "—");
  const monthLabel = (m: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup type="single" value={String(months)} onValueChange={(v) => v && setMonths(Number(v))} aria-label={t("reports.range")} className="w-full sm:w-auto sm:self-start">
        {RANGES.map((n) => (
          <ToggleGroupItem key={n} value={String(n)} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
            {t("reports.months", { count: n })}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <StatGrid columns={2} className="lg:grid-cols-4">
        <StatCard label={t("savings.analytics.allocated")}>
          <PerCurrency list={r.allocated} />
        </StatCard>
        <StatCard label={t("savings.analytics.onTrack")}>{r.onTrack}</StatCard>
        <StatCard label={t("savings.analytics.behind")}>{r.behind + r.overdue}</StatCard>
        <StatCard label={t("savings.analytics.completed")}>{r.completed}</StatCard>
      </StatGrid>
      {r.underfunded > 0 ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm" data-testid="underfunded-count">
          {t("dashboard.underfunded", { count: r.underfunded })}
        </p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("savings.analytics.monthly")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("savings.analytics.rateHint")}</p>
        </CardHeader>
        <CardContent>
          {/* a phone: one row for each month (no sideways scroll); from sm up the table */}
          <ul className="flex flex-col divide-y sm:hidden" data-testid="monthly-list">
            {r.months.length === 0 ? <li className="py-4 text-center text-sm text-muted-foreground">{t("savings.analytics.noData")}</li> : null}
            {r.months.map((m) => (
              <li key={m.month} className="flex items-start justify-between gap-3 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium">{monthLabel(m.month)}</span>
                  <span className="text-xs text-muted-foreground">
                    {t("savings.analytics.contributed")} {money(m.contributed, r.currency)} · {t("savings.analytics.withdrawn")} {money(m.withdrawn, r.currency)}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-sm font-semibold tabular-nums">{money(m.net, r.currency)}</span>
                  <span className="text-xs text-muted-foreground">
                    {t("savings.analytics.rate")} {rate(m.net, m.income)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block">
          <DataTable
            empty={t("savings.analytics.noData")}
            rows={r.months}
            rowKey={(m) => m.month}
            columns={[
              { header: t("savings.analytics.month"), cell: (m) => monthLabel(m.month) },
              { header: t("savings.analytics.contributed"), className: "hidden text-right sm:table-cell", cell: (m) => money(m.contributed, r.currency) },
              { header: t("savings.analytics.withdrawn"), className: "hidden text-right sm:table-cell", cell: (m) => money(m.withdrawn, r.currency) },
              { header: t("savings.analytics.monthly"), className: "text-right font-medium", cell: (m) => money(m.net, r.currency) },
              { header: t("savings.analytics.income"), className: "hidden text-right md:table-cell", cell: (m) => money(m.income, r.currency) },
              { header: t("savings.analytics.rate"), className: "text-right", cell: (m) => rate(m.net, m.income) },
            ]}
          />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** The savings goals: what is set aside for each, how it goes against its date, and the analytics. A goal is a claim on money that stays in the accounts. */
export function Savings() {
  const { t } = useTranslation();
  const { api, tick, canWrite } = useFinanceContext();
  const [creating, setCreating] = useState(false);
  const list = useLoad(() => api.savingsGoals(true), [api, tick]);
  const goals = list.data?.goals ?? [];
  const live = goals.filter((g) => !g.archived);
  const archived = goals.filter((g) => g.archived);
  return (
    <>
      <PageTitle
        description={t("savings.hint")}
        actions={
          canWrite ? (
            <Button onClick={() => setCreating(true)} data-testid="new-goal">
              <Plus aria-hidden="true" />
              {t("savings.new")}
            </Button>
          ) : null
        }
      >
        {t("nav.savings")}
      </PageTitle>
      {creating ? <NewGoal onClose={() => setCreating(false)} /> : null}
      <Tabs defaultValue="goals">
        <TabsList>
          <TabsTrigger value="goals">{t("savings.tabGoals")}</TabsTrigger>
          <TabsTrigger value="analytics">{t("savings.tabAnalytics")}</TabsTrigger>
        </TabsList>
        <TabsContent value="goals" className="flex flex-col gap-4">
          {list.loading && !list.data ? <Loading /> : <ErrorAlert error={list.error} />}
          {list.data ? (
            <StatGrid columns={2}>
              <StatCard label={t("savings.totalSaved")}>
                <PerCurrency list={list.data.allocated} />
              </StatCard>
            </StatGrid>
          ) : null}
          {list.data && live.length === 0 ? <p className="text-sm text-muted-foreground">{t("savings.empty")}</p> : null}
          <div className="grid gap-3 lg:grid-cols-2">
            {live.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </div>
          {archived.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">{t("savings.archivedCount", { count: archived.length })}</h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {archived.map((g) => (
                  <GoalCard key={g.id} goal={g} />
                ))}
              </div>
            </section>
          ) : null}
        </TabsContent>
        <TabsContent value="analytics">
          <Analytics />
        </TabsContent>
      </Tabs>
    </>
  );
}
