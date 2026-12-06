import { useAuth } from "@huponx/auth-client";
import { Button, Card, CardContent, PageTitle } from "@huponx/ui-kit";
import { useOptionalWorkspace } from "@huponx/workspace-client";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { BillPanel } from "../components/BillPanel";
import { DictPanel } from "../components/DictPanel";
import { EvnPanel } from "../components/EvnPanel";
import { FinancePanel } from "../components/FinancePanel";
import { ICONS, parseApps, visibleApps } from "../lib/apps";
import { withWorkspace } from "../lib/appLink";
import { applyOrder } from "../lib/order";
import { useHomeLayout } from "../lib/useHomeLayout";

/** The applications the user may use, one card each. The list is the runtime configuration (APPS), without Admin. */
export function Home() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  // the workspace chosen in the sidebar; none for a user who may not use workspaces (then the workspace widgets are plain cards)
  const ws = useOptionalWorkspace();
  const active = ws?.active;
  const configured = useMemo(() => parseApps(window.__env__?.APPS), []);
  // a widget is named in the language of the user; the name of APPS stays for a plain card and for a widget that has no translation
  const apps = useMemo(() => configured.map((a) => (a.widget ? { ...a, name: t(`home.widgets.${a.widget}`, { defaultValue: a.name }) } : a)), [configured, t]);
  // a key the gateway does not know is never allowed: the card stays hidden instead of open to everybody
  const { order, hidden, move, toggleHidden } = useHomeLayout();
  // entered from the Profile page (/?customize=1); the home has no button of its own for it
  const [params, setParams] = useSearchParams();
  const customizing = params.get("customize") === "1";
  const [moved, setMoved] = useState("");
  const all = applyOrder(visibleApps(apps, can), order);
  const urls = all.map((a) => a.url);
  // a hidden card is shown (dimmed, with its switch) while customizing, and not at all otherwise: it is not even rendered, so it asks nothing of the services
  const shown = customizing ? all : all.filter((a) => !hidden.includes(a.url));
  const reorder = (name: string, url: string, delta: number) => {
    const next = move(urls, url, delta);
    setMoved(t("home.moved", { name, position: next.indexOf(url) + 1, total: next.length }));
  };
  const toggle = (name: string, url: string) => {
    const nowHidden = toggleHidden(url);
    setMoved(t(nowHidden ? "home.hiddenNow" : "home.shownNow", { name }));
  };
  const toolbar = (name: string, url: string, i: number) => (
    <div className="mb-1 flex justify-end gap-1">
      <Button type="button" variant="outline" size="icon-sm" aria-label={t(hidden.includes(url) ? "home.show" : "home.hide", { name })} aria-pressed={hidden.includes(url)} onClick={() => toggle(name, url)}>
        {hidden.includes(url) ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
      <Button type="button" variant="outline" size="icon-sm" aria-label={t("home.moveUp", { name })} disabled={i === 0} onClick={() => reorder(name, url, -1)}>
        <ChevronUp aria-hidden="true" />
      </Button>
      <Button type="button" variant="outline" size="icon-sm" aria-label={t("home.moveDown", { name })} disabled={i === all.length - 1} onClick={() => reorder(name, url, 1)}>
        <ChevronDown aria-hidden="true" />
      </Button>
    </div>
  );
  return (
    <>
      <PageTitle
        description={active ? t("home.workspace", { name: active.kind === "personal" ? t("workspace.personalName") : active.name }) : t("home.subtitle")}
        actions={
          customizing ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setParams({}, { replace: true });
                setMoved("");
              }}
            >
              {t("home.done")}
            </Button>
          ) : undefined
        }
      >
        {t("home.greeting", { name: user?.name || user?.email || user?.sub || "" })}
      </PageTitle>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-apps">
          {all.length > 0 ? t("home.allHidden") : t("home.none")}
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map((a, i) => {
            const Icon = a.icon ? ICONS[a.icon] : undefined;
            if (a.widget === "dict-review") {
              return (
                <li key={a.url} className={hidden.includes(a.url) ? "opacity-50" : undefined}>
                  {customizing && toolbar(a.name, a.url, i)}
                  <DictPanel app={a} />
                </li>
              );
            }
            if (a.widget === "finance-summary" && active) {
              return (
                <li key={a.url} className={hidden.includes(a.url) ? "opacity-50" : undefined}>
                  {customizing && toolbar(a.name, a.url, i)}
                  <FinancePanel app={a} workspaceId={active.id} />
                </li>
              );
            }
            if (a.widget === "evn-summary" && active) {
              return (
                <li key={a.url} className={hidden.includes(a.url) ? "opacity-50" : undefined}>
                  {customizing && toolbar(a.name, a.url, i)}
                  <EvnPanel app={a} workspaceId={active.id} />
                </li>
              );
            }
            if (a.widget === "bill-summary" && active) {
              return (
                <li key={a.url} className={hidden.includes(a.url) ? "opacity-50" : undefined}>
                  {customizing && toolbar(a.name, a.url, i)}
                  <BillPanel app={a} workspaceId={active.id} />
                </li>
              );
            }
            return (
              <li key={a.url} className={hidden.includes(a.url) ? "opacity-50" : undefined}>
                {customizing && toolbar(a.name, a.url, i)}
                <a href={withWorkspace(a.url, active?.id)} aria-label={t("home.open", { name: a.name })} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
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
