import { Button, Card, CardContent, Progress, progressTone, Skeleton, formatDate, formatCompactMoneyWithCurrency, formatMoney, FitText, MaskedValue, MoneyKeyboardProvider } from "@huponx/ui-kit";
import { CalendarClock, CreditCard, HandCoins, TriangleAlert, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinance, useIdentity } from "../api";
import type { FinanceSummary } from "../api";
import { ICONS } from "../lib/apps";
import { QuickAddDialog } from "./QuickAddDialog";
import type { PortalApp } from "../lib/apps";
import { withWorkspace } from "../lib/appLink";

/**
 * The card of Money on the home page: net worth, the month against the budget and a quick add. The workspace is the one chosen
 * in the sidebar (the page of the portal is keyed by it). A failure leaves the link to the app only.
 */
export function FinancePanel({ app, workspaceId }: { app: PortalApp; workspaceId: string }) {
  const { t, i18n } = useTranslation();
  const finance = useFinance();
  const identity = useIdentity();
  const [summary, setSummary] = useState<FinanceSummary>();
  const [hide, setHide] = useState(false);
  const [keyboard, setKeyboard] = useState<"numeric" | "text">("numeric");
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    let live = true;
    // the user may hide balances until tapped (a setting of Money, stored on the server); a failed read leaves them shown
    Promise.all([finance.summary(workspaceId), identity.getMySettings("money").catch(() => ({}) as Record<string, unknown>)])
      .then(([s, settings]) => {
        if (!live) return;
        setHide(settings.hideBalances === true);
        setKeyboard(settings.moneyKeyboard === "text" ? "text" : "numeric");
        setSummary(s);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [finance, identity, workspaceId]);

  const stopRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    stopRef.current = load();
    // The numbers change in Money: read them again when the user comes back to this tab.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      stopRef.current();
      stopRef.current = load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stopRef.current();
    };
  }, [load]);

  function reload() {
    stopRef.current();
    stopRef.current = load();
  }
  const Icon = (app.icon && ICONS[app.icon]) || Wallet;
  const base = app.url.endsWith("/") ? app.url : `${app.url}/`;
  const lang = i18n.resolvedLanguage;
  const moreUrl = `${base}w/${encodeURIComponent(workspaceId)}/transactions/new`;
  const moneyCompact = (minor: number) => formatCompactMoneyWithCurrency(minor, summary?.currency ?? "", lang);
  const money = (minor: number) => formatMoney(minor, summary?.currency ?? "", lang);
  const budget = summary?.budget;
  const pct = budget && budget.amount > 0 ? (budget.spent / budget.amount) * 100 : 0;
  // what is to be paid by the end of the month, and of what: only the kinds that have something
  const md = summary?.monthDue;
  const monthDueTotal = md ? md.cards + md.installments + md.debts : 0;
  const monthDueParts = md
    ? [
        md.cards > 0 ? t("home.finance.monthDueCards", { amount: money(md.cards) }) : "",
        md.installments > 0 ? t("home.finance.monthDueInstallments", { amount: money(md.installments) }) : "",
        md.debts > 0 ? t("home.finance.monthDueDebts", { amount: money(md.debts) }) : "",
      ].filter(Boolean)
    : [];
  // what is due soon: the next installment period, card payment and debt payment, the soonest first
  const due: { testId: string; dueOn: string; row: Omit<DueRowProps, "testId"> }[] = [];
  if (summary?.nextInstallment) {
    const x = summary.nextInstallment;
    due.push({
      testId: "finance-next-installment",
      dueOn: x.dueOn,
      row: {
        icon: <CalendarClock className="size-4" aria-hidden="true" />,
        title: t("home.finance.dueInstallment", { plan: x.plan, card: x.card }),
        meta: [t("home.finance.duePeriod", { period: x.period }), t("home.finance.dueOn", { date: formatDate(x.dueOn, lang) })],
        amount: formatMoney(x.amount, x.currency, lang),
        overdue: x.overdue ? t("home.finance.dueOverdue") : undefined,
      },
    });
  }
  if (summary?.nextCard) {
    const x = summary.nextCard;
    due.push({
      testId: "finance-next-card",
      dueOn: x.dueOn,
      row: {
        icon: <CreditCard className="size-4" aria-hidden="true" />,
        title: t("home.finance.dueCard", { card: x.card }),
        meta: [t("home.finance.dueOn", { date: formatDate(x.dueOn, lang) })],
        amount: formatMoney(x.amount, x.currency, lang),
        overdue: x.overdue ? t("home.finance.dueOverdue") : undefined,
      },
    });
  }
  if (summary?.nextDebt) {
    const x = summary.nextDebt;
    due.push({
      testId: "finance-next-debt",
      dueOn: x.dueOn,
      row: {
        icon: <HandCoins className="size-4" aria-hidden="true" />,
        title: t("home.finance.dueDebt", { who: x.counterparty }),
        meta: [...(x.period ? [t("home.finance.duePeriod", { period: x.period })] : []), t("home.finance.dueOn", { date: formatDate(x.dueOn, lang) })],
        amount: formatMoney(x.amount, x.currency, lang),
        overdue: x.overdue ? t("home.finance.dueOverdue") : undefined,
      },
    });
  }
  due.sort((a, b) => a.dueOn.localeCompare(b.dueOn));

  return (
    <Card className="h-full" data-testid="finance-panel">
      <CardContent className="space-y-4">
        <a href={withWorkspace(app.url, workspaceId)} aria-label={t("home.open", { name: app.name })} className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <Icon className="size-6" />
          </span>
          <span className="truncate font-medium">{app.name}</span>
        </a>
        {failed ? (
          <p className="text-sm text-muted-foreground" data-testid="finance-unavailable">
            {t("home.finance.unavailable")}
          </p>
        ) : !summary ? (
          <Skeleton className="h-16 w-full" data-testid="finance-loading" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("home.finance.netWorth")}</p>
                <p className="text-2xl font-semibold tabular-nums" data-testid="finance-networth">
                  <FitText
                    compact={
                      <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                        {moneyCompact(summary.netWorth)}
                      </MaskedValue>
                    }
                  >
                    <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                      {money(summary.netWorth)}
                    </MaskedValue>
                  </FitText>
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("home.finance.spent")}</p>
                <p className="text-2xl font-semibold tabular-nums" data-testid="finance-spent">
                  <FitText compact={moneyCompact(summary.expense)}>{money(summary.expense)}</FitText>
                </p>
                {budget ? <p className="text-sm text-muted-foreground">{t("home.finance.ofBudget", { budget: money(budget.amount) })}</p> : null}
              </div>
            </div>
            {budget ? <Progress value={Math.min(100, pct)} tone={progressTone(pct)} aria-label={t("home.finance.budgetUsed")} className="h-2" /> : <p className="text-sm text-muted-foreground">{t("home.finance.noBudget")}</p>}
            {monthDueTotal > 0 ? (
              <div data-testid="finance-month-due">
                <p className="text-sm text-muted-foreground">{t("home.finance.monthDue")}</p>
                <p className="text-2xl font-semibold tabular-nums" data-testid="finance-month-due-total">
                  <FitText
                    compact={
                      <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                        {moneyCompact(monthDueTotal)}
                      </MaskedValue>
                    }
                  >
                    <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                      {money(monthDueTotal)}
                    </MaskedValue>
                  </FitText>
                </p>
                <p className="text-sm text-muted-foreground" data-testid="finance-month-due-split">
                  <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                    {monthDueParts.join(" · ")}
                  </MaskedValue>
                </p>
              </div>
            ) : null}
            {summary.overdueDebts > 0 ? (
              <p className="flex items-center gap-2 text-sm text-warning-ink" data-testid="finance-overdue">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {t("home.finance.overdue", { count: summary.overdueDebts })}
              </p>
            ) : null}
            {summary.overdueInstallments > 0 ? (
              <p className="flex items-center gap-2 text-sm text-warning-ink" data-testid="finance-overdue-installments">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {t("home.finance.overdueInstallments", { count: summary.overdueInstallments })}
              </p>
            ) : null}
            {due.length > 0 ? (
              <div className="flex flex-col gap-2" data-testid="finance-upcoming">
                <p className="text-sm font-medium">{t("home.finance.upcoming")}</p>
                <ul className="divide-y rounded-lg border px-3">
                  {due.map((x) => (
                    <DueRow key={x.testId} {...x.row} testId={x.testId} />
                  ))}
                </ul>
                {summary.dueCount > due.length ? (
                  <a href={`${base}w/${encodeURIComponent(workspaceId)}/dashboard`} className="self-start text-sm text-primary underline-offset-4 hover:underline" data-testid="finance-more-due">
                    {t("home.finance.dueMore", { count: summary.dueCount - due.length })}
                  </a>
                ) : null}
              </div>
            ) : null}
            <Button className="w-full" onClick={() => setAdding(true)}>
              {t("home.finance.add")}
            </Button>
            <MoneyKeyboardProvider value={keyboard}>
              <QuickAddDialog workspaceId={workspaceId} moreUrl={moreUrl} open={adding} onOpenChange={setAdding} onSaved={reload} />
            </MoneyKeyboardProvider>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** One payment that is due soon: what it is, when, and how much. An overdue one is marked with a warning. */
interface DueRowProps {
  testId: string;
  icon: React.ReactNode;
  title: string;
  meta: string[];
  amount: string;
  overdue?: string;
}
function DueRow({ testId, icon, title, meta, amount, overdue }: DueRowProps) {
  return (
    <li className="flex items-start gap-3 py-2.5" data-testid={testId} data-overdue={!!overdue}>
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="break-words text-sm font-medium">{title}</span>
        {overdue ? (
          <span className="flex items-center gap-1 text-xs font-medium text-warning-ink">
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
            {overdue}
          </span>
        ) : null}
        <span className="text-xs text-muted-foreground">{meta.join(" · ")}</span>
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums">{amount}</span>
    </li>
  );
}
