import { useAuth } from "@huponx/auth-client";
import { Button, Card, CardContent, PageTitle } from "@huponx/ui-kit";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { DictPanel } from "../components/DictPanel";
import { FinancePanel } from "../components/FinancePanel";
import { ICONS, parseApps, visibleApps } from "../lib/apps";
import { applyOrder } from "../lib/order";
import { useHomeOrder } from "../lib/useHomeOrder";

/** The applications the user may use, one card each. The list is the runtime configuration (APPS), without Admin. */
export function Home() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const apps = useMemo(() => parseApps(window.__env__?.APPS), []);
  // a key the gateway does not know is never allowed: the card stays hidden instead of open to everybody
  const { order, move } = useHomeOrder();
  // entered from the Profile page (/?customize=1); the home has no button of its own for it
  const [params, setParams] = useSearchParams();
  const customizing = params.get("customize") === "1";
  const [moved, setMoved] = useState("");
  const shown = applyOrder(visibleApps(apps, can), order);
  const urls = shown.map((a) => a.url);
  const reorder = (name: string, url: string, delta: number) => {
    const next = move(urls, url, delta);
    setMoved(t("home.moved", { name, position: next.indexOf(url) + 1, total: next.length }));
  };
  const toolbar = (name: string, url: string, i: number) => (
    <div className="mb-1 flex justify-end gap-1">
      <Button type="button" variant="outline" size="icon-sm" aria-label={t("home.moveUp", { name })} disabled={i === 0} onClick={() => reorder(name, url, -1)}>
        <ChevronUp aria-hidden="true" />
      </Button>
      <Button type="button" variant="outline" size="icon-sm" aria-label={t("home.moveDown", { name })} disabled={i === shown.length - 1} onClick={() => reorder(name, url, 1)}>
        <ChevronDown aria-hidden="true" />
      </Button>
    </div>
  );
  return (
    <>
      <PageTitle
        description={t("home.subtitle")}
        actions={
          customizing ? (
            <Button type="button" size="sm" onClick={() => { setParams({}, { replace: true }); setMoved(""); }}>
              {t("home.done")}
            </Button>
          ) : undefined
        }
      >{t("home.greeting", { name: user?.name || user?.email || user?.sub || "" })}</PageTitle>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-apps">
          {t("home.none")}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((a, i) => {
            const Icon = a.icon ? ICONS[a.icon] : undefined;
            if (a.widget === "dict-review") {
              return (
                <li key={a.url} className="sm:col-span-2">
                  {customizing && toolbar(a.name, a.url, i)}
                  <DictPanel app={a} />
                </li>
              );
            }
            if (a.widget === "finance-summary") {
              return (
                <li key={a.url} className="sm:col-span-2">
                  {customizing && toolbar(a.name, a.url, i)}
                  <FinancePanel app={a} />
                </li>
              );
            }
            return (
              <li key={a.url}>
                {customizing && toolbar(a.name, a.url, i)}
                <a href={a.url} aria-label={t("home.open", { name: a.name })} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <Card className="h-full transition-colors hover:bg-accent">
                    <CardContent className="flex items-center gap-4">
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-lg font-semibold text-primary-ink" aria-hidden="true">
                        {Icon ? <Icon className="size-6" /> : a.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate font-medium">{a.name}</span>
                    </CardContent>
                  </Card>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">
        {moved}
      </p>
    </>
  );
}
