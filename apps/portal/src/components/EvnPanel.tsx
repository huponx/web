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
import { withWorkspace } from "../lib/appLink";

const PAGE = 500;
/** A stop for a service that never ends its pages. */
const MAX_PAGES = 5;

/** How many accounts the card shows; the others are a count that leads to the app. */
const SHOWN = 3;

type Account = { id: string; label: string; summary: EvnSummary };
type State = { kind: "loading" } | { kind: "failed" } | { kind: "none" } | { kind: "ready"; accounts: Account[]; more: number };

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
      const usage = new Set(providers.filter((p) => p.category === "electricity" && p.kinds.includes("usage")).map((p) => p.id));
      const found = connections.filter((c) => usage.has(c.providerId));
      if (found.length === 0) return set({ kind: "none" });
      const today = todayIn(EVN_TIME_ZONE);
      const accounts = await Promise.all(
        found.slice(0, SHOWN).map(async (c): Promise<Account> => {
          const records: IntegrationRecord[] = [];
          let token = "";
          for (let i = 0; i < MAX_PAGES; i++) {
            const page = await api.records(workspaceId, c.id, { kind: "usage", granularity: "day", from: `${shiftMonth(today.slice(0, 7), -1)}-01`, to: today, pageSize: PAGE, ...(token ? { pageToken: token } : {}) });
            records.push(...page.records);
            token = page.next;
            if (!token) break;
          }
          return { id: c.id, label: c.label || c.providerName, summary: summarize(records, today) };
        }),
      );
      set({ kind: "ready", accounts, more: found.length - accounts.length });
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
  const ready = state.kind === "ready" ? state : undefined;

  return (
    <Card className="h-full" data-testid="evn-panel">
      <CardContent className="space-y-4">
        <a href={withWorkspace(app.url, workspaceId)} aria-label={t("home.open", { name: app.name })} className="flex items-center gap-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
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
        ) : !ready ? (
          <Skeleton className="h-16 w-full" data-testid="evn-loading" />
        ) : (
          <>
            {ready.accounts.map((acc, i) => {
              const id = (name: string) => (i === 0 ? `evn-${name}` : `evn-${name}-${i}`);
              const s = acc.summary;
              return (
                <div key={acc.id} className="space-y-2" data-testid={id("account")}>
                  {ready.accounts.length > 1 ? <p className="truncate text-sm font-medium">{acc.label}</p> : null}
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">{t("home.evn.today")}</p>
                      <p className="text-lg font-semibold tabular-nums" data-testid={id("today")}>
                        {kwh(s.today)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">{t("home.evn.yesterday")}</p>
                      <p className="text-lg font-semibold tabular-nums" data-testid={id("yesterday")}>
                        {kwh(s.yesterday)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">{t("home.evn.month")}</p>
                      <p className="text-lg font-semibold tabular-nums" data-testid={id("month")}>
                        {kwh(s.month)}
                      </p>
                    </div>
                  </div>
                  {s.lastMonthSame !== undefined ? (
                    <p className="text-sm text-muted-foreground" data-testid={id("last-month")}>
                      {t("home.evn.lastMonth", { value: kwh(s.lastMonthSame) })}
                    </p>
                  ) : null}
                </div>
              );
            })}
            {ready.more > 0 ? (
              <a href={withWorkspace(app.url, workspaceId)} className="block text-sm text-muted-foreground underline-offset-2 hover:underline" data-testid="evn-more">
                {t("home.evn.more", { count: ready.more })}
              </a>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
