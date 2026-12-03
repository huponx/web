import type { IntegrationRecord } from "@huponx/integration-client";
import { Card, CardContent, Skeleton, todayIn } from "@huponx/ui-kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useIntegration } from "../api";
import { ICONS } from "../lib/apps";
import type { PortalApp } from "../lib/apps";
import { EVN_TIME_ZONE, shiftMonth, summarize } from "../lib/evn";
import type { EvnSummary } from "../lib/evn";
import { Zap } from "lucide-react";

const PAGE = 500;
/** A stop for a service that never ends its pages. */
const MAX_PAGES = 5;

type State = { kind: "loading" } | { kind: "failed" } | { kind: "none" } | { kind: "ready"; summary: EvnSummary };

/**
 * The card of the electricity on the home page: today, yesterday and the month so far against the last one, from the
 * `usage` records of the first electricity account of the workspace chosen in the sidebar. A failure leaves the link to the
 * app only.
 */
export function EvnPanel({ app, workspaceId }: { app: PortalApp; workspaceId: string }) {
  const { t, i18n } = useTranslation();
  const api = useIntegration();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    let live = true;
    const set = (s: State) => live && setState(s);
    (async () => {
      const [connections, providers] = await Promise.all([api.connections(workspaceId), api.providers()]);
      const usage = new Set(providers.filter((p) => p.kinds.includes("usage")).map((p) => p.id));
      const connection = connections.find((c) => usage.has(c.providerId));
      if (!connection) return set({ kind: "none" });
      const today = todayIn(EVN_TIME_ZONE);
      const records: IntegrationRecord[] = [];
      let token = "";
      for (let i = 0; i < MAX_PAGES; i++) {
        const page = await api.records(workspaceId, connection.id, { kind: "usage", granularity: "day", from: `${shiftMonth(today.slice(0, 7), -1)}-01`, to: today, pageSize: PAGE, ...(token ? { pageToken: token } : {}) });
        records.push(...page.records);
        token = page.next;
        if (!token) break;
      }
      set({ kind: "ready", summary: summarize(records, today) });
    })().catch(() => set({ kind: "failed" }));
    return () => {
      live = false;
    };
  }, [api, workspaceId]);

  const stopRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    stopRef.current = load();
    // a sync ends in the background: read again when the user comes back to this tab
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

  const Icon = (app.icon && ICONS[app.icon]) || Zap;
  const number = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 });
  const kwh = (v: number | undefined) => (v === undefined ? "—" : t("home.evn.kwh", { value: number.format(v) }));
  const s = state.kind === "ready" ? state.summary : undefined;

  return (
    <Card className="h-full" data-testid="evn-panel">
      <CardContent className="space-y-4">
        <a href={app.url} aria-label={t("home.open", { name: app.name })} className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <Icon className="size-6" />
          </span>
          <span className="truncate font-medium">{app.name}</span>
        </a>
        {state.kind === "failed" ? (
          <p className="text-sm text-muted-foreground" data-testid="evn-unavailable">
            {t("home.evn.unavailable")}
          </p>
        ) : state.kind === "none" ? (
          <p className="text-sm text-muted-foreground" data-testid="evn-none">
            {t("home.evn.none")}
          </p>
        ) : !s ? (
          <Skeleton className="h-16 w-full" data-testid="evn-loading" />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("home.evn.today")}</p>
                <p className="text-lg font-semibold tabular-nums" data-testid="evn-today">
                  {kwh(s.today)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("home.evn.yesterday")}</p>
                <p className="text-lg font-semibold tabular-nums" data-testid="evn-yesterday">
                  {kwh(s.yesterday)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t("home.evn.month")}</p>
                <p className="text-lg font-semibold tabular-nums" data-testid="evn-month">
                  {kwh(s.month)}
                </p>
              </div>
            </div>
            {s.lastMonthSame !== undefined ? (
              <p className="text-sm text-muted-foreground" data-testid="evn-last-month">
                {t("home.evn.lastMonth", { value: kwh(s.lastMonthSame) })}
              </p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
