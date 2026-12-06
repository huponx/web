import { Card, CardContent, FitText, formatCompactMoneyWithCurrency, formatDate, formatMoney, Skeleton } from "@huponx/ui-kit";
import { Receipt, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBill } from "../api";
import type { BillSide, BillSummary } from "../api";
import { ICONS } from "../lib/apps";
import type { PortalApp } from "../lib/apps";
import { withWorkspace } from "../lib/appLink";

/** How many bills that are due next the panel lists. */
const UPCOMING = 3;

/**
 * The card of Bill on the home page: what is left to pay and to collect, what is overdue, and the next bills due. The
 * workspace is the one chosen in the sidebar (the page of the portal is keyed by it). A failure leaves the link to the app
 * only.
 */
export function BillPanel({ app, workspaceId }: { app: PortalApp; workspaceId: string }) {
  const { t, i18n } = useTranslation();
  const bill = useBill();
  const [summary, setSummary] = useState<BillSummary>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    let live = true;
    bill
      .summary(workspaceId)
      .then((s) => {
        if (!live) return;
        setSummary(s);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [bill, workspaceId]);

  const stopRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    stopRef.current = load();
    // The bills change in Bill: read them again when the user comes back to this tab.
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

  const Icon = (app.icon && ICONS[app.icon]) || Receipt;
  const base = app.url.endsWith("/") ? app.url : `${app.url}/`;
  const lang = i18n.resolvedLanguage;
  const at = (path: string) => `${base}w/${encodeURIComponent(workspaceId)}/${path}`;
  const money = (minor: number, currency: string) => formatMoney(minor, currency, lang);
  // each currency of a side on its own line; a side with nothing left shows a dash
  const figures = (sides: BillSide[], pick: (s: BillSide) => number) => {
    const rows = sides.filter((s) => pick(s) > 0);
    return rows.length ? rows.map((s) => ({ whole: money(pick(s), s.currency), short: formatCompactMoneyWithCurrency(pick(s), s.currency, lang) })) : [{ whole: "—", short: "—" }];
  };
  const overdue = summary ? summary.payable.filter((s) => s.overdue > 0) : [];

  return (
    <Card className="h-full" data-testid="bill-panel">
      <CardContent className="space-y-4">
        <a href={withWorkspace(app.url, workspaceId)} aria-label={t("home.open", { name: app.name })} className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <Icon className="size-6" />
          </span>
          <span className="truncate font-medium">{app.name}</span>
        </a>
        {failed ? (
          <p className="text-sm text-muted-foreground" data-testid="bill-unavailable">
            {t("home.bill.unavailable")}
          </p>
        ) : !summary ? (
          <Skeleton className="h-16 w-full" data-testid="bill-loading" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("home.bill.toPay")}</p>
                <div className="text-2xl font-semibold tabular-nums" data-testid="bill-to-pay">
                  {figures(summary.payable, (s) => s.remaining).map((f) => (
                    <p key={f.whole}>
                      <FitText compact={f.short}>{f.whole}</FitText>
                    </p>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("home.bill.toCollect")}</p>
                <div className="text-2xl font-semibold tabular-nums" data-testid="bill-to-collect">
                  {figures(summary.receivable, (s) => s.remaining).map((f) => (
                    <p key={f.whole}>
                      <FitText compact={f.short}>{f.whole}</FitText>
                    </p>
                  ))}
                </div>
              </div>
            </div>
            {overdue.length > 0 ? (
              <p className="flex items-center gap-2 text-sm text-warning-ink" data-testid="bill-overdue">
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                {t("home.bill.overdue", { amount: overdue.map((s) => money(s.overdue, s.currency)).join(" · ") })}
              </p>
            ) : null}
            {summary.upcoming.length > 0 ? (
              <ul className="divide-y overflow-hidden rounded-lg border" data-testid="bill-upcoming" aria-label={t("home.bill.upcoming")}>
                {summary.upcoming.slice(0, UPCOMING).map((b) => (
                  <li key={b.id}>
                    <a href={at(`bills/${encodeURIComponent(b.id)}`)} className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{b.name}</span>
                        <span className="block text-xs text-muted-foreground">{t("home.bill.due", { date: formatDate(b.dueOn, lang) })}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{money(b.remaining, b.currency)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("home.bill.nothingDue")}</p>
            )}
            <a href={at("bills")} className="block text-center text-sm font-medium text-primary hover:underline">
              {t("home.bill.all")}
            </a>
          </>
        )}
      </CardContent>
    </Card>
  );
}
