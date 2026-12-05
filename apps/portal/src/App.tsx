import { AccountMenu, HeaderNotifications, MaintenanceBanner, RequireAuth } from "@huponx/auth-client";
import { useAuth } from "@huponx/auth-client";
import { AppShell, Button, Loading, PageMessage, systemStyleOf, translateApiError, UiMessagesProvider, useSystemStyle } from "@huponx/ui-kit";
import type { Crumb, NavItem, ShellLabels, ShellLink, SystemStyleReply } from "@huponx/ui-kit";
import { defaultWorkspace, lastWorkspace, useOptionalWorkspace, useWorkspace, workspaceApi, workspaceLabels, WorkspacePage, WorkspaceProvider, WorkspaceSidebarSwitch } from "@huponx/workspace-client";
import { Bell, Home as HomeIcon, History, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { LANGUAGE_STORAGE_KEY, languages } from "./i18n";
import { PortalLogo } from "./Logo";
import { Home } from "./pages/Home";
import { Notifications as NotificationSettings } from "./pages/Notifications";
import { Profile } from "./pages/Profile";
import { MyActivityPage, WorkspaceAudit } from "./pages/Activity";
import { Security } from "./pages/Security";

// NavLink of React Router fits the link of the shell
const link = NavLink as unknown as ShellLink;

/** Applies the style the administrator picked for the whole system (the cached one is used until it arrives). */
function SystemStyle() {
  const { client } = useAuth();
  useSystemStyle(() => client.api<SystemStyleReply>("GET", "/api/ui-style").then(systemStyleOf));
  return null;
}

/** The text of the labels of the shared workspace screens, in the language of the portal. */
function useWorkspaceLabels() {
  const { t } = useTranslation();
  return workspaceLabels(t);
}

/** /w/:workspaceId/...: the page of the workspace of the URL, or a message when it is not one of the user's. */
function WorkspaceGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { active, loading, error } = useWorkspace();
  const { workspaceId } = useParams();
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
  // keyed by the workspace: nothing of the previous one (the numbers of its widgets) stays on screen
  return <Fragment key={workspaceId}>{children}</Fragment>;
}

/** The members, invitations and settings of the workspace of the URL (the screen is shared with Money and Bill). */
function WorkspaceSettingsPage() {
  const { client, user } = useAuth();
  const api = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  const { active } = useWorkspace();
  const go = useNavigate();
  const { can } = useAuth();
  if (!active) return null;
  // the events of the workspace are shown under its settings: only to its owner and admins (the service answers NOT_FOUND to anybody else)
  const audit = (active.role === "owner" || active.role === "admin") && active.kind === "family" && can("POST /api/audit/workspaces/{workspace_id}/events/search");
  return (
    <div className="flex flex-col gap-8">
      <WorkspacePage api={api} workspace={active} userId={user?.sub ?? ""} labels={labels} onGone={(personalId) => go(personalId ? `/w/${personalId}` : "/")} />
      {audit ? <WorkspaceAudit workspaceId={active.id} /> : null}
    </div>
  );
}

function RedirectToWorkspace() {
  const { workspaceId } = useParams();
  return <Navigate to={`/w/${workspaceId}/workspace`} replace />;
}

/** / opens the workspace used last, or the personal one. */
function Landing() {
  const { workspaces, loading } = useWorkspace();
  const { user } = useAuth();
  // the query goes along: /?customize=1 (from the profile) must still open the customize mode of the workspace page
  const { search } = useLocation();
  if (loading) return <Loading />;
  const w = defaultWorkspace(workspaces, user?.sub ? lastWorkspace(user.sub) : undefined);
  return w ? <Navigate to={{ pathname: `/w/${w.id}`, search }} replace /> : <Home />;
}

/** The frame: the menu (with the workspace switcher for a user who has workspaces) and the pages. */
function Shell() {
  const { t } = useTranslation();
  const { can, client, user } = useAuth();
  const { pathname } = useLocation();
  const ws = useOptionalWorkspace();
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  // outside a workspace (/profile, ...) the one used last is the chosen one: the switcher still shows it
  const shown = ws ? (ws.active ?? defaultWorkspace(ws.workspaces, user?.sub ? lastWorkspace(user.sub) : undefined)) : undefined;
  const home = shown ? `/w/${shown.id}` : "/";
  const items: NavItem[] = [
    { to: home, label: t("nav.home"), icon: HomeIcon, end: true },
    ...(shown ? [{ to: `${home}/workspace`, label: t("nav.workspace"), icon: UsersRound }] : []),
    { to: "/profile", label: t("nav.profile"), icon: UserRound },
    { to: "/security", label: t("nav.security"), icon: ShieldCheck },
    ...(can("GET /api/audit/me/events") ? [{ to: "/activity", label: t("nav.myActivity"), icon: History }] : []),
    // every signed-in user holds it once the gateway has the route
    ...(can("GET /api/notifications/preferences") ? [{ to: "/notifications", label: t("nav.notifications"), icon: Bell }] : []),
  ];
  const current = items.find((i) => i.to !== home && i.to === pathname);
  const breadcrumbs: Crumb[] = [{ label: t("nav.home"), to: current ? home : undefined }, ...(current ? [{ label: current.label }] : [])];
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
      logo={<PortalLogo />}
      brand={t("shell.brand")}
      items={items}
      breadcrumbs={breadcrumbs}
      link={link}
      labels={shellLabels}
      userMenu={<AccountMenu languages={languages} languageStorageKey={LANGUAGE_STORAGE_KEY} settings={{ to: "/profile", labelKey: "nav.profile" }} />}
      banner={<MaintenanceBanner />}
      notifications={<HeaderNotifications />}
      sidebarTop={ws ? ({ collapsed }) => <WorkspaceSidebarSwitch api={wsApi} labels={labels} collapsed={collapsed} activeId={shown?.id} /> : undefined}
    >
      <Routes>
        {ws ? (
          <>
            <Route path="/" element={<Landing />} />
            <Route
              path="/w/:workspaceId"
              element={
                <WorkspaceGate>
                  <Home />
                </WorkspaceGate>
              }
            />
            <Route
              path="/w/:workspaceId/workspace"
              element={
                <WorkspaceGate>
                  <WorkspaceSettingsPage />
                </WorkspaceGate>
              }
            />
            {/* the old address of the events of the workspace: they are now on its page */}
            <Route path="/w/:workspaceId/audit" element={<RedirectToWorkspace />} />
          </>
        ) : (
          <Route path="/" element={<Home />} />
        )}
        <Route path="/profile" element={<Profile />} />
        <Route path="/security" element={<Security />} />
        {can("GET /api/audit/me/events") ? <Route path="/activity" element={<MyActivityPage />} /> : null}
        {can("GET /api/notifications/preferences") ? <Route path="/notifications" element={<NotificationSettings />} /> : null}
        <Route path="*" element={<PageMessage>{t("common.notFound")}</PageMessage>} />
      </Routes>
    </AppShell>
  );
}

/** Gives the shell the workspaces of the user (only to a user the gateway lets use them): the URL names the active one. */
function Frame() {
  const { client, user, can } = useAuth();
  const api = useMemo(() => workspaceApi(client), [client]);
  const nav = useNavigate();
  const match = useMatch("/w/:workspaceId/*");
  const section = match?.params["*"]?.split("/")[0] ?? "";
  const [, remembered] = useState(0);
  if (!can("workspace.use")) return <Shell />;
  return (
    <WorkspaceProvider
      api={api}
      userId={user?.sub ?? ""}
      activeId={match?.params.workspaceId}
      // outside a workspace (/profile, ...) the choice is only remembered (by the provider): the page stays, the menu is drawn again
      onSwitch={(id) => (match ? nav(section === "workspace" ? `/w/${id}/${section}` : `/w/${id}`) : remembered((n) => n + 1))}
    >
      <Shell />
    </WorkspaceProvider>
  );
}

export function App() {
  const { t, i18n } = useTranslation();
  // the texts of the shared components of the kit (loading, field errors, ...) in the language of the app
  const messages = {
    loading: t("common.loading"),
    somethingWrong: t("common.somethingWrong"),
    apiError: (e: unknown) => translateApiError(e, i18n, t("common.somethingWrong")),
    required: t("common.required"),
    invalidEmail: t("common.invalidEmail"),
    invalidFormat: t("common.invalidFormat"),
    clearField: (label: string) => t("common.clearField", { label }),
    saving: t("common.autoSaving"),
    saved: t("common.autoSaved"),
  };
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
        <Frame />
      </UiMessagesProvider>
    </RequireAuth>
  );
}
