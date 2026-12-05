import { Button, Card, CardContent, CardHeader, CardTitle, DataTable, ErrorAlert, Loading, MoneyField, MonthStepper, Progress, progressTone, StickyBar, ResponsiveDialog, tone, useAction, useLoad, CategoryIcon, FitText } from "@huponx/ui-kit";
import { History } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { BudgetLine } from "../finance";

/** The columns of a row from sm up: category, budget, spent, remaining, history. */
const ROW_GRID = "sm:grid-cols-[minmax(0,1.6fr)_minmax(9rem,1fr)_minmax(6rem,0.8fr)_minmax(0,1.4fr)_2.5rem] sm:gap-4";
/** The name of a cell on a phone, where the header row is not there; for a screen reader on a wide screen too. */
const CELL_LABEL = "text-xs text-muted-foreground sm:sr-only";

const thisMonthStart = () => new Date().toISOString().slice(0, 7);

function History_({ categoryId, name, onClose }: { categoryId?: string; name: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { api, money, currency } = useFinanceContext();
  const h = useLoad(() => api.budgetHistory(categoryId), [api, categoryId]);
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("budgets.history", { name })}>
      <ErrorAlert error={h.error} />
      <DataTable
        empty={t("budgets.noHistory")}
        rows={h.data ?? []}
        rowKey={(r) => r.id}
        columns={[
          { header: t("budgets.from"), cell: (r) => r.from.slice(0, 7) },
          { header: t("budgets.until"), cell: (r) => (r.to ? r.to.slice(0, 7) : t("budgets.ongoing")) },
          { header: t("budgets.amount"), className: "text-right", cell: (r) => money(r.amount, currency) },
        ]}
      />
    </ResponsiveDialog>
  );
}

/** A budget cell: editable for the current month and later (it applies from that month on), read-only for a past month. */
function BudgetCell({ line, categoryId, month, readOnly, onSaved }: { line: BudgetLine; categoryId?: string; month: string; readOnly: boolean; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, currency, manager } = useFinanceContext();
  const act = useAction();
  const [value, setValue] = useState<number | null>(line.hasBudget ? line.budget : null);
  async function commit() {
    const same = (value ?? 0) === (line.hasBudget ? line.budget : 0);
    if (same) return;
    const from = `${month}`;
    const r = await act.run(() => (value === null || value === 0 ? api.clearBudget(categoryId, from) : categoryId ? api.setCategoryBudget(categoryId, value, from) : api.setWorkspaceBudget(value, from)));
    if (r !== undefined) onSaved();
  }
  if (readOnly || !manager) return <span className="tabular-nums">{line.hasBudget ? <MoneyText v={line.budget} /> : "—"}</span>;
  return (
    <div className="flex flex-col gap-1" onBlur={() => void commit()} onKeyDown={(e) => e.key === "Enter" && void commit()}>
      <MoneyField label={t("budgets.amount")} hideLabel={true} value={value} onValueChange={setValue} currency={currency} shorthand locale={i18n.resolvedLanguage} />
      <ErrorAlert error={act.error} />
    </div>
  );
}

function MoneyText({ v }: { v: number }) {
  const { money } = useFinanceContext();
  return <>{money(v)}</>;
}

/** The overall budget and the budget per category. Effective-dated: a change applies from the month, never rewrites an earlier one. */
export function Budgets() {
  const { t, i18n } = useTranslation();
  const { api, month, setMonth, categories, money, moneyCompact, tick, reload, family } = useFinanceContext();
  const [hist, setHist] = useState<{ id?: string; name: string }>();
  const b = useLoad(() => api.budgets(month), [api, month, tick]);
  if (b.loading) return <Loading />;
  if (!b.data) return <ErrorAlert error={b.error} />;
  const d = b.data;
  const past = month < thisMonthStart();
  const pct = d.workspace.hasBudget && d.workspace.budget > 0 ? (d.workspace.spent / d.workspace.budget) * 100 : 0;
  const name = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  return (
    <>
      {hist ? <History_ categoryId={hist.id} name={hist.name} onClose={() => setHist(undefined)} /> : null}
      {/* the title and the month stay at the top while the list scrolls (the offset cancels the padding of the page) */}
      <StickyBar className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight sm:text-2xl">{t("nav.budgets")}</h1>
        <MonthStepper value={month} onChange={setMonth} locale={i18n.resolvedLanguage} className="inline-flex w-auto shrink-0" labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
      </StickyBar>
      <p className="text-sm text-muted-foreground">{family ? t("budgets.familyHint") : t("budgets.hint")}</p>
      {past ? (
        <p className="text-sm text-muted-foreground" role="status">
          {t("budgets.pastHint")}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("budgets.fromMonth", { month })}</p>
      )}
      <ErrorAlert error={b.error} />
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{t("budgets.workspace")}</CardTitle>
          <Button variant="ghost" size="sm" className={tone.edit} onClick={() => setHist({ name: t("budgets.workspace") })}>
            <History aria-hidden="true" />
            {t("budgets.historyButton")}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm text-muted-foreground">{t("budgets.budget")}</span>
              <BudgetCell key={`ws-${month}-${d.workspace.budget}`} line={d.workspace} month={month} readOnly={past} onSaved={reload} />
            </div>
            <div className="flex flex-col">
              <span className="text-sm text-muted-foreground">{t("budgets.spent")}</span>
              <FitText className="text-lg font-semibold tabular-nums" compact={moneyCompact(d.workspace.spent)}>
                {money(d.workspace.spent)}
              </FitText>
            </div>
            <div className="flex flex-col">
              <span className="text-sm text-muted-foreground">{t("budgets.remaining")}</span>
              <FitText className={`text-lg font-semibold tabular-nums ${d.workspace.remaining < 0 ? "text-destructive" : ""}`} compact={d.workspace.hasBudget ? moneyCompact(d.workspace.remaining) : undefined}>
                {d.workspace.hasBudget ? money(d.workspace.remaining) : "—"}
              </FitText>
            </div>
          </div>
          {d.workspace.hasBudget ? <Progress value={Math.min(100, pct)} tone={progressTone(pct)} aria-label={t("budgets.workspace")} className="h-2.5" /> : null}
          {d.workspace.hasBudget ? (
            <div className="text-sm text-muted-foreground">
              <p>{t("budgets.allocated", { amount: money(d.allocated), total: money(d.workspace.budget) })}</p>
              <p>{t("budgets.unallocated", { amount: money(d.unallocated) })}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("budgets.noWorkspaceBudget")}</p>
          )}
          {d.otherSpent.length > 0 ? <p className="text-xs text-muted-foreground">{t("budgets.otherCurrencies", { list: d.otherSpent.map((m) => money(m.amount, m.currency)).join(", ") })}</p> : null}
          {d.workspace.hasBudget && d.workspace.remaining < 0 ? (
            <p role="alert" className="text-sm text-destructive">
              {t("budgets.overWorkspace")}
            </p>
          ) : null}
        </CardContent>
      </Card>
      {/* one list: a card per category on a phone, a row of columns from sm up (the cells are the same, so the budget is edited in one place) */}
      <div className="ui-glass overflow-hidden rounded-xl border bg-card shadow-(--shadow-card)">
        <div aria-hidden="true" className={`${ROW_GRID} hidden border-b px-4 py-3 text-sm font-medium text-muted-foreground sm:grid`}>
          <span>{t("form.category")}</span>
          <span>{t("budgets.budget")}</span>
          <span className="text-right">{t("budgets.spent")}</span>
          <span>{t("budgets.remaining")}</span>
          <span />
        </div>
        <ul className="divide-y">
          {d.categories.map((l) => {
            const cat = categories.find((c) => c.id === l.categoryId);
            const limited = l.hasBudget && l.budget > 0;
            const share = limited ? (l.spent / l.budget) * 100 : 0;
            return (
              <li key={l.categoryId} className={`${ROW_GRID} relative flex flex-col gap-3 px-4 py-3 sm:grid sm:items-center`}>
                <span className="flex min-w-0 items-center gap-2 pr-10 font-medium sm:pr-0">
                  <CategoryIcon category={cat} />
                  <span className="truncate">{name(l.categoryId)}</span>
                  {!l.hasBudget && l.spent > 0 ? <span className="text-xs font-normal whitespace-nowrap text-muted-foreground">{t("budgets.noBudgetSpent")}</span> : null}
                </span>
                <div className="order-last flex flex-col gap-1 sm:order-none">
                  <span className={CELL_LABEL}>{t("budgets.budget")}</span>
                  <BudgetCell key={`${l.categoryId}-${month}-${l.budget}`} line={l} categoryId={l.categoryId} month={month} readOnly={past} onSaved={reload} />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:contents">
                  <div className="flex flex-col gap-0.5 sm:text-right">
                    <span className={CELL_LABEL}>{t("budgets.spent")}</span>
                    <span className="tabular-nums">{money(l.spent)}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className={CELL_LABEL}>{t("budgets.remaining")}</span>
                    {limited ? (
                      <>
                        <span className={`text-sm tabular-nums ${l.remaining < 0 ? "text-destructive" : ""}`}>{money(l.remaining)}</span>
                        <Progress value={Math.min(100, share)} tone={progressTone(share)} aria-label={name(l.categoryId)} className="h-1.5" />
                      </>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`${tone.edit} absolute top-2 right-2 sm:static sm:justify-self-end`}
                  aria-label={t("budgets.history", { name: name(l.categoryId) })}
                  onClick={() => setHist({ id: l.categoryId, name: name(l.categoryId) })}
                >
                  <History aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
