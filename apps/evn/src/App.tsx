import { AccountMenu, Can, HeaderNotifications, MaintenanceBanner, RequireAuth, useAuth } from "@huponx/auth-client";
import { AppShell, BottomNav, Button, Loading, PageMessage, systemStyleOf, UiMessagesProvider, useSystemStyle } from "@huponx/ui-kit";
import type { Crumb, NavItem, ShellLabels, ShellLink, SystemStyleReply } from "@huponx/ui-kit";
import { JoinWorkspace, landingWorkspace, useWorkspace, workspaceApi, WorkspacePage, WorkspaceProvider, WorkspaceSidebarSwitch } from "@huponx/workspace-client";
import { CalendarDays, Ellipsis, Gauge, Plug, Settings, TrendingUp, UsersRound } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { ROUTES } from "./authz";
import { EvnProvider, useEvn } from "./context";
import { LANGUAGE_STORAGE_KEY, languages } from "./i18n";
import { EvnLogo } from "./Logo";
import { uiMessages } from "./messages";
import { Forecast } from "./pages/Forecast";
import { IntegrationsPage } from "./pages/Integrations";
import { More } from "./pages/More";
import { Months } from "./pages/Months";
import { Overview } from "./pages/Overview";
import { SettingsPage } from "./pages/Settings";
import { useWorkspaceLabels } from "./workspaceLabels";

// NavLink of React Router fits the link of the shell
const link = NavLink as unknown as ShellLink;

const SECTIONS = ["overview", "months", "forecast", "accounts", "settings", "workspace", "more"];

/** Applies the style the administrator picked for the whole system (the cached one is used until it arrives). */
function SystemStyle() {
  const { client } = useAuth();
  useSystemStyle(() => client.api<SystemStyleReply>("GET", "/api/ui-style").then(systemStyleOf));
  return null;
}

/** The frame of a workspace: the switcher, the menu, the bottom bar on a phone. */
function Shell() {
  const { t } = useTranslation();
  const { workspace } = useEvn();
  const { client, user } = useAuth();
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const base = `/w/${workspace.id}`;
  const item = (to: string, label: string, icon: NavItem["icon"], end = false): NavItem => ({ to: `${base}/${to}`, label, icon, end });
  const items: NavItem[] = [item("overview", t("nav.overview"), Gauge), item("months", t("nav.months"), CalendarDays), item("forecast", t("nav.forecast"), TrendingUp)];
  const bottomItems = [item("accounts", t("nav.accounts"), Plug), item("workspace", t("nav.workspace"), UsersRound), item("settings", t("nav.settings"), Settings)];
  const section = pathname.split("/")[3] ?? "overview";
  const current = [...items, ...bottomItems].find((i) => i.to === `${base}/${section}`) ?? (section === "more" ? { label: t("nav.more"), to: undefined } : undefined);
  const wsName = workspace.kind === "personal" ? t("workspace.personalName") : workspace.name;
  const breadcrumbs: Crumb[] = [{ label: wsName, to: `${base}/overview` }, ...(current ? [{ label: current.label }] : [])];
  const shellLabels: ShellLabels = {
    navigation: t("shell.navigation"),
    collapse: t("shell.collapse"),
    expand: t("shell.expand"),
    openMenu: t("shell.openMenu"),
    closeMenu: t("shell.closeMenu"),
    backToTop: t("shell.backToTop"),
    breadcrumb: t("shell.breadcrumb"),
    theme: { group: t("shell.theme.group"), light: t("shell.theme.light"), dark: t("shell.theme.dark"), system: t("shell.theme.system") },
  };
  return (
    <AppShell
      pageKey={pathname}
      logo={<EvnLogo />}
      brand={t("shell.brand")}
      items={items}
      bottomItems={bottomItems}
      breadcrumbs={breadcrumbs}
      link={link}
      labels={shellLabels}
      userMenu={<AccountMenu languages={languages} languageStorageKey={LANGUAGE_STORAGE_KEY} portalUrl={window.__env__?.PORTAL_URL} />}
      banner={<MaintenanceBanner />}
      notifications={<HeaderNotifications />}
      sidebarTop={({ collapsed }) => <WorkspaceSidebarSwitch api={wsApi} labels={labels} collapsed={collapsed} />}
      bottomBar={
        <BottomNav
          label={t("shell.navigation")}
          link={link}
          items={[item("overview", t("nav.overview"), Gauge), item("months", t("nav.months"), CalendarDays), item("forecast", t("nav.forecast"), TrendingUp), item("more", t("nav.more"), Ellipsis)]}
        />
      }
    >
      <Routes>
        <Route path="overview" element={<Overview />} />
        <Route path="months" element={<Months />} />
        <Route path="forecast" element={<Forecast />} />
        <Route path="accounts" element={<IntegrationsPage />} />
        <Route path="workspace" element={<WorkspacePage api={wsApi} workspace={workspace} userId={user?.sub ?? ""} labels={labels} onGone={(personalId) => nav(personalId ? `/w/${personalId}/overview` : "/")} />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="more" element={<More />} />
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="*" element={<PageMessage compact>{t("common.notFound")}</PageMessage>} />
      </Routes>
    </AppShell>
  );
}

/** /w/:workspaceId/...: the workspace of the URL, or a message when it is not one of the user's. */
function WorkspaceRoute() {
  const { t } = useTranslation();
  const { active, loading, error } = useWorkspace();
  const { workspaceId } = useParams();
  const { can } = useAuth();
  if (loading) return <Loading />;
  if (!active) {
    return (
      <PageMessage>
        {error ? t("common.somethingWrong") : t("workspace.notFound")}{" "}
        <NavLink to="/" className="underline">
          {t("workspace.goHome")}
        </NavLink>
      </PageMessage>
    );
  }
  // keyed by the workspace: nothing of the previous one (data, drafts, filters) stays on screen; without the capability nothing is read
  return can(ROUTES.integrations) ? (
    <EvnProvider key={workspaceId} workspace={active}>
      <Shell />
    </EvnProvider>
  ) : (
    <PageMessage>{t("common.notAllowed")}</PageMessage>
  );
}

/** / opens the workspace used last, or the personal one. */
function Landing() {
  const { workspaces, loading } = useWorkspace();
  const { user } = useAuth();
  // the portal opens an app with ?workspace=<id>: the workspace the user chose there
  const { search } = useLocation();
  if (loading) return <Loading />;
  const w = landingWorkspace(workspaces, user?.sub, search);
  return w ? <Navigate to={`/w/${w.id}/overview`} replace /> : null;
}

/** /join/:token: what opens from an invitation link. */
function Join() {
  const { token = "" } = useParams();
  const { client } = useAuth();
  const labels = useWorkspaceLabels();
  const ws = useWorkspace();
  const api = useMemo(() => workspaceApi(client), [client]);
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <JoinWorkspace
        api={api}
        token={token}
        labels={labels}
        onJoined={(w) => {
          ws.reload();
          ws.select(w.id);
        }}
      />
    </div>
  );
}

function Frame() {
  const { client, user } = useAuth();
  const api = useMemo(() => workspaceApi(client), [client]);
  const nav = useNavigate();
  const match = useMatch("/w/:workspaceId/*");
  const section = match?.params["*"]?.split("/")[0] ?? "";
  return (
    <WorkspaceProvider api={api} userId={user?.sub ?? ""} activeId={match?.params.workspaceId} onSwitch={(id) => nav(`/w/${id}/${SECTIONS.includes(section) ? section : "overview"}`)}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/join/:token" element={<Join />} />
        <Route path="/w/:workspaceId/*" element={<WorkspaceRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </WorkspaceProvider>
  );
}

export function App() {
  const { t, i18n } = useTranslation();
  const messages = uiMessages(t, i18n);
  return (
    <RequireAuth
      loading={<Loading label={t("common.signingIn")} />}
      signingOut={<Loading label={t("common.signingOut")} />}
      error={({ message, retry }) => (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <p>{message}</p>
          <Button onClick={retry}>{t("common.tryAgain")}</Button>
        </div>
      )}
    >
      <UiMessagesProvider value={messages}>
        <SystemStyle />
        <Can route={ROUTES.workspaces} fallback={<PageMessage>{t("common.notAllowed")}</PageMessage>}>
          <Frame />
        </Can>
      </UiMessagesProvider>
    </RequireAuth>
  );
}
