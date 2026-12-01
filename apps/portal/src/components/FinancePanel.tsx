import { Button, Card, CardContent, Progress, progressTone, SelectField, Skeleton, formatMoney, FitText, MaskedValue, MoneyKeyboardProvider } from "@huponx/ui-kit";
import { TriangleAlert, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinance, useIdentity } from "../api";
import type { FinanceSummary, FinanceWorkspace } from "../api";
import { ICONS } from "../lib/apps";
import { QuickAddDialog } from "./QuickAddDialog";
import type { PortalApp } from "../lib/apps";

const STORE = "portal.finance.workspace";
const remembered = (): string => {
  try {
    return localStorage.getItem(STORE) ?? "";
  } catch {
    return "";
  }
};
const remember = (id: string) => {
  try {
    localStorage.setItem(STORE, id);
  } catch {
    // a private window: the choice is not kept
  }
};

/**
 * The card of Money on the home page: net worth, the month against the budget and a quick add. The workspace is the one the
 * user chose last here (kept in this browser), else the personal one. A failure leaves the link to the app only.
 */
export function FinancePanel({ app }: { app: PortalApp }) {
  const { t, i18n } = useTranslation();
  const finance = useFinance();
  const identity = useIdentity();
  const [workspaces, setWorkspaces] = useState<FinanceWorkspace[]>([]);
  const [active, setActive] = useState<FinanceWorkspace>();
  const [summary, setSummary] = useState<FinanceSummary>();
  const [hide, setHide] = useState(false);
  const [keyboard, setKeyboard] = useState<"numeric" | "text">("numeric");
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const choice = useRef(remembered());

  const load = useCallback(() => {
    let live = true;
    finance
      .workspaces()
      .then(async (list) => {
        const ws = list.find((w) => w.id === choice.current) ?? list[0];
        if (!ws) throw new Error("no workspace");
        // the user may hide balances until tapped (a setting of Money, stored on the server); a failed read leaves them shown
        const [s, settings] = await Promise.all([finance.summary(ws.id), identity.getMySettings("money").catch(() => ({}) as Record<string, unknown>)]);
        if (!live) return;
        setHide(settings.hideBalances === true);
        setKeyboard(settings.moneyKeyboard === "text" ? "text" : "numeric");
        setWorkspaces(list);
        setActive(ws);
        setSummary(s);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [finance, identity]);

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
  function choose(id: string) {
    choice.current = id;
    remember(id);
    setSummary(undefined);
    reload();
  }

  const Icon = (app.icon && ICONS[app.icon]) || Wallet;
  const base = app.url.endsWith("/") ? app.url : `${app.url}/`;
  const lang = i18n.resolvedLanguage;
  const moreUrl = active ? `${base}w/${encodeURIComponent(active.id)}/transactions/new` : app.url;
  const money = (minor: number) => formatMoney(minor, summary?.currency ?? "", lang);
  const budget = summary?.budget;
  const pct = budget && budget.amount > 0 ? (budget.spent / budget.amount) * 100 : 0;

  return (
    <Card className="h-full" data-testid="finance-panel">
      <CardContent className="space-y-4">
        <a href={app.url} aria-label={t("home.open", { name: app.name })} className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <Icon className="size-6" />
          </span>
          <span className="truncate font-medium">{app.name}</span>
        </a>
        {workspaces.length > 1 && active ? (
          <SelectField
            label={t("home.finance.workspace")}
            value={active.id}
            onValueChange={choose}
            options={workspaces.map((w) => ({ value: w.id, label: w.kind === "personal" ? t("home.finance.personal") : w.name || t("home.finance.family") }))}
          />
        ) : null}
        {failed ? (
          <p className="text-sm text-muted-foreground" data-testid="finance-unavailable">
            {t("home.finance.unavailable")}
          </p>
        ) : !summary || !active ? (
          <Skeleton className="h-16 w-full" data-testid="finance-loading" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("home.finance.netWorth")}</p>
                <p className="text-2xl font-semibold tabular-nums" data-testid="finance-networth">
                  <FitText>
                    <MaskedValue masked={hide} showLabel={t("home.finance.show")} hideLabel={t("home.finance.hide")}>
                      {money(summary.netWorth)}
                    </MaskedValue>
                  </FitText>
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("home.finance.spent")}</p>
                <p className="text-2xl font-semibold tabular-nums" data-testid="finance-spent">
                  <FitText>{money(summary.expense)}</FitText>
                </p>
                {budget ? <p className="text-sm text-muted-foreground">{t("home.finance.ofBudget", { budget: money(budget.amount) })}</p> : null}
              </div>
            </div>
            {budget ? <Progress value={Math.min(100, pct)} tone={progressTone(pct)} aria-label={t("home.finance.budgetUsed")} className="h-2" /> : <p className="text-sm text-muted-foreground">{t("home.finance.noBudget")}</p>}
            {summary.overdueDebts > 0 ? (
              <p className="flex items-center gap-2 text-sm text-warning-ink" data-testid="finance-overdue">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {t("home.finance.overdue", { count: summary.overdueDebts })}
              </p>
            ) : null}
            <Button className="w-full" onClick={() => setAdding(true)}>
              {t("home.finance.add")}
            </Button>
            <MoneyKeyboardProvider value={keyboard}>
              <QuickAddDialog workspaceId={active.id} moreUrl={moreUrl} open={adding} onOpenChange={setAdding} onSaved={reload} />
            </MoneyKeyboardProvider>
          </>
        )}
      </CardContent>
    </Card>
  );
}
