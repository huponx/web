import { AccountMenu, Can, HeaderNotifications, MaintenanceBanner, RequireAuth, useAuth } from "@huponx/auth-client";
import { AppShell, BottomNav, Button, Loading, PageMessage, systemStyleOf, ToastProvider, UiMessagesProvider, useSystemStyle } from "@huponx/ui-kit";
import type { Crumb, NavItem, ShellLabels, ShellLink, SystemStyleReply } from "@huponx/ui-kit";
import { JoinWorkspace, landingWorkspace, useWorkspace, workspaceApi, WorkspacePage, WorkspaceProvider, WorkspaceSidebarSwitch } from "@huponx/workspace-client";
import { Ellipsis, LayoutDashboard, Plug, Plus, Receipt, Repeat, Settings, TrendingUp, UsersRound, CalendarDays } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { ROUTES } from "./authz";
import { LANGUAGE_STORAGE_KEY, languages } from "./i18n";
import { BillLogo } from "./Logo";
import { uiMessages } from "./messages";
import { BillForm } from "./components/BillForm";
import { BillProvider, useBill } from "./context";
import { BillDetailPage } from "./pages/BillDetail";
import { Bills } from "./pages/Bills";
import { CalendarPage } from "./pages/Calendar";
import { Dashboard } from "./pages/Dashboard";
import { IntegrationsPage } from "./pages/Integrations";
import { More } from "./pages/More";
import { Recurring } from "./pages/Recurring";
import { Reports } from "./pages/Reports";
import { SettingsPage } from "./pages/Settings";
import { useWorkspaceLabels } from "./workspaceLabels";

// NavLink of React Router fits the link of the shell
const link = NavLink as unknown as ShellLink;

const SECTIONS = ["dashboard", "bills", "calendar", "recurring", "reports", "workspace", "integrations", "settings", "more"];

/** Applies the style the administrator picked for the whole system (the cached one is used until it arrives). */
function SystemStyle() {
  const { client } = useAuth();
  useSystemStyle(() => client.api<SystemStyleReply>("GET", "/api/ui-style").then(systemStyleOf));
  return null;
}

/** The frame of a workspace: the switcher, the menu, the quick add, the bottom bar on a phone. */
function Shell() {
  const { t } = useTranslation();
  const { workspace, canWrite, reload, userId } = useBill();
  const { client, can } = useAuth();
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [newBill, setNewBill] = useState(false);
  const base = `/w/${workspace.id}`;
  const item = (to: string, label: string, icon: NavItem["icon"], end = false): NavItem => ({ to: `${base}/${to}`, label, icon, end });
  const items: NavItem[] = [
    item("dashboard", t("nav.dashboard"), LayoutDashboard),
    item("bills", t("nav.bills"), Receipt),
    item("calendar", t("nav.calendar"), CalendarDays),
    item("recurring", t("nav.recurring"), Repeat),
    item("reports", t("nav.reports"), TrendingUp),
  ];
  const bottomItems = [item("workspace", t("nav.workspace"), UsersRound), ...(can(ROUTES.integrations) ? [item("integrations", t("nav.integrations"), Plug)] : []), item("settings", t("nav.settings"), Settings)];
  const section = pathname.split("/")[3] ?? "dashboard";
  const current = [...items, ...bottomItems].find((i) => i.to === `${base}/${section}`) ?? (section === "more" ? { label: t("nav.more"), to: undefined } : undefined);
  const wsName = workspace.kind === "personal" ? t("workspace.personalName") : workspace.name;
  const breadcrumbs: Crumb[] = [
    { label: wsName, to: `${base}/dashboard` },
    ...(current ? [{ label: current.label, to: section === "bills" && pathname.split("/")[4] ? `${base}/bills` : undefined }] : []),
    ...(section === "bills" && pathname.split("/")[4] ? [{ label: t("bill.crumb") }] : []),
  ];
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
  const headerActions = (
    <div className="flex items-center gap-1">
      {canWrite ? (
        <Button size="sm" className="max-md:hidden" onClick={() => setNewBill(true)} data-testid="quick-add" title={t("form.newTitle")}>
          <Plus aria-hidden="true" />
          {t("bills.new")}
        </Button>
      ) : null}
      <HeaderNotifications />
    </div>
  );
  return (
    <ToastProvider labels={{ undo: t("common.undo"), undoFailed: t("common.undoFailed") }} onUndone={reload}>
      <AppShell
        pageKey={pathname}
        logo={<BillLogo />}
        brand={t("shell.brand")}
        items={items}
        bottomItems={bottomItems}
        breadcrumbs={breadcrumbs}
        link={link}
        labels={shellLabels}
        userMenu={<AccountMenu languages={languages} languageStorageKey={LANGUAGE_STORAGE_KEY} portalUrl={window.__env__?.PORTAL_URL} />}
        banner={<MaintenanceBanner />}
        notifications={headerActions}
        sidebarTop={({ collapsed }) => <WorkspaceSidebarSwitch api={wsApi} labels={labels} collapsed={collapsed} />}
        bottomBar={
          <BottomNav
            label={t("shell.navigation")}
            link={link}
            items={[item("dashboard", t("nav.dashboard"), LayoutDashboard), item("bills", t("nav.bills"), Receipt), item("reports", t("nav.reports"), TrendingUp), item("more", t("nav.more"), Ellipsis)]}
            action={canWrite ? { label: t("form.newTitle"), icon: Plus, onClick: () => setNewBill(true), testId: "bottom-add" } : undefined}
          />
        }
      >
        <Can route={ROUTES.bills} fallback={<PageMessage compact>{t("common.notAllowed")}</PageMessage>}>
          <Routes>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="bills" element={<Bills />} />
            <Route path="bills/:billId" element={<BillDetailPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="recurring" element={<Recurring />} />
            <Route path="reports" element={<Reports />} />
            <Route path="workspace" element={<WorkspacePage api={wsApi} workspace={workspace} userId={userId} labels={labels} onGone={(personalId) => nav(personalId ? `/w/${personalId}/dashboard` : "/")} />} />
            <Route
              path="integrations"
              element={
                <Can route={ROUTES.integrations} fallback={<PageMessage compact>{t("common.notAllowed")}</PageMessage>}>
                  <IntegrationsPage />
                </Can>
              }
            />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="more" element={<More />} />
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="*" element={<PageMessage compact>{t("common.notFound")}</PageMessage>} />
          </Routes>
        </Can>
      </AppShell>
      {newBill ? (
        <BillForm
          onClose={() => setNewBill(false)}
          onDone={(b) => {
            reload();
            nav(`${base}/bills/${b.id}`);
          }}
        />
      ) : null}
    </ToastProvider>
  );
}

/** /w/:workspaceId/...: the workspace of the URL, or a message when it is not one of the user's. */
function WorkspaceRoute() {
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
  // keyed by the workspace: nothing of the previous one (data, drafts, filters) stays on screen
  return (
    <BillProvider key={workspaceId} workspace={active}>
      <Shell />
    </BillProvider>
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
  return w ? <Navigate to={`/w/${w.id}/dashboard`} replace /> : null;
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
    <WorkspaceProvider api={api} userId={user?.sub ?? ""} activeId={match?.params.workspaceId} onSwitch={(id) => nav(`/w/${id}/${SECTIONS.includes(section) ? section : "dashboard"}`)}>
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
