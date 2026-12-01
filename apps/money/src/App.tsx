import { AccountMenu, Can, HeaderNotifications, RequireAuth, useAuth } from "@huponx/auth-client";
import {
  AppShell, BottomNav, Button, Loading, PageMessage, systemStyleOf, ToastProvider, translateApiError, UiMessagesProvider, useSystemStyle, WorkspaceSwitcher,
} from "@huponx/ui-kit";
import type { Crumb, NavItem, ShellLabels, ShellLink, SystemStyleReply } from "@huponx/ui-kit";
import { CreateFamilyDialog, defaultWorkspace, JoinWorkspace, lastWorkspace, useWorkspace, workspaceApi, WorkspaceProvider } from "@huponx/workspace-client";
import {
  ArrowLeftRight, Ellipsis, Home, Landmark, LayoutDashboard, ListOrdered, PiggyBank, Plus, PlusCircle, Settings, Tags, Target, TrendingUp, HandCoins, UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useParams } from "react-router-dom";
import { LANGUAGE_STORAGE_KEY, languages } from "./i18n";
import { MoneyLogo } from "./Logo";
import { QuickAdd } from "./components/QuickAdd";
import { FinanceProvider, useFinanceContext } from "./context";
import { AccountDetail } from "./pages/AccountDetail";
import { Accounts } from "./pages/Accounts";
import { AddTransaction } from "./pages/AddTransaction";
import { Budgets } from "./pages/Budgets";
import { Categories } from "./pages/Categories";
import { Dashboard } from "./pages/Dashboard";
import { DebtDetail } from "./pages/DebtDetail";
import { Debts } from "./pages/Debts";
import { InstallmentDetail } from "./pages/InstallmentDetail";
import { More } from "./pages/More";
import { Reports } from "./pages/Reports";
import { Savings } from "./pages/Savings";
import { SavingsDetail } from "./pages/SavingsDetail";
import { Transactions } from "./pages/Transactions";
import { SettingsPage } from "./pages/Settings";
import { WorkspacePage } from "./pages/WorkspacePage";
import { useWorkspaceLabels } from "./workspaceLabels";

// NavLink of React Router fits the link of the shell
const link = NavLink as unknown as ShellLink;

const SECTIONS = ["dashboard", "transactions", "transfer", "accounts", "debts", "budgets", "savings", "reports", "categories", "workspace", "settings", "more"];

/** Applies the style the administrator picked for the whole system (the cached one is used until it arrives). */
function SystemStyle() {
  const { client } = useAuth();
  useSystemStyle(() => client.api<SystemStyleReply>("GET", "/api/ui-style").then(systemStyleOf));
  return null;
}

/** The frame of a workspace: the switcher, the menu, the quick add, the bottom bar on a phone. */
function Shell() {
  const { t } = useTranslation();
  const { workspace, canWrite, reload } = useFinanceContext();
  const ws = useWorkspace();
  const { client } = useAuth();
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  const { pathname } = useLocation();
  const [quick, setQuick] = useState(false);
  const [creating, setCreating] = useState(false);
  const base = `/w/${workspace.id}`;

  // N opens the quick add from anywhere, unless a field has the focus
  useEffect(() => {
    if (!canWrite) return;
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest("[role=dialog]"))) return;
      e.preventDefault();
      setQuick(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canWrite]);

  const nav = (to: string, label: string, icon: NavItem["icon"], end = false): NavItem => ({ to: `${base}/${to}`, label, icon, end });
  const items: NavItem[] = [
    nav("dashboard", t("nav.dashboard"), LayoutDashboard),
    nav("transactions", t("nav.transactions"), ListOrdered, true),
    ...(canWrite ? [nav("transactions/new", t("nav.add"), PlusCircle), nav("transfer", t("nav.transfer"), ArrowLeftRight)] : []),
    nav("accounts", t("nav.accounts"), Landmark),
    nav("debts", t("nav.debts"), HandCoins),
    nav("budgets", t("nav.budgets"), PiggyBank),
    nav("savings", t("nav.savings"), Target),
    nav("reports", t("nav.reports"), TrendingUp),
    nav("categories", t("nav.categories"), Tags),
  ];
  const bottomItems = [nav("workspace", t("nav.workspace"), UsersRound), nav("settings", t("nav.settings"), Settings)];
  const section = pathname.split("/")[3] ?? "dashboard";
  const current = [...items, ...bottomItems].find((i) => i.to === `${base}/${section}`) ?? (section === "more" ? { label: t("nav.more") } : undefined);
  const wsName = workspace.kind === "personal" ? t("workspace.personalName") : workspace.name;
  const breadcrumbs: Crumb[] = [{ label: wsName, to: `${base}/dashboard` }, ...(current ? [{ label: current.label }] : [])];
  const shellLabels: ShellLabels = {
    navigation: t("shell.navigation"), collapse: t("shell.collapse"), expand: t("shell.expand"), openMenu: t("shell.openMenu"), closeMenu: t("shell.closeMenu"),
    backToTop: t("shell.backToTop"), breadcrumb: t("shell.breadcrumb"), theme: { group: t("shell.theme.group"), light: t("shell.theme.light"), dark: t("shell.theme.dark"), system: t("shell.theme.system") },
  };
  const switcherLabels = { switch: t("workspace.switch"), personal: t("workspace.personal"), families: t("workspace.families"), create: t("workspace.newFamily") };
  const switchable = ws.workspaces.map((w) => ({ id: w.id, kind: w.kind, name: w.kind === "personal" ? t("workspace.personalName") : w.name }));
  const headerActions = (
    <div className="flex items-center gap-1">
      {canWrite ? (
        <Button size="sm" className="max-md:hidden" onClick={() => setQuick(true)} data-testid="quick-add" title={t("form.quickTitle")}>
          <Plus aria-hidden="true" />
          {t("form.quickButton")}
        </Button>
      ) : null}
      <HeaderNotifications />
    </div>
  );
  return (
    <ToastProvider labels={{ undo: t("form.undo"), undoFailed: t("form.undoFailed") }} onUndone={reload}>
      <AppShell
        pageKey={pathname}
        logo={<MoneyLogo />}
        brand={t("shell.brand")}
        items={items}
        bottomItems={bottomItems}
        breadcrumbs={breadcrumbs}
        link={link}
        labels={shellLabels}
        userMenu={<AccountMenu languages={languages} languageStorageKey={LANGUAGE_STORAGE_KEY} portalUrl={window.__env__?.PORTAL_URL} />}
        notifications={headerActions}
        sidebarTop={({ collapsed }) => (
          <WorkspaceSwitcher workspaces={switchable} activeId={workspace.id} onSelect={ws.select} onCreate={() => setCreating(true)} labels={switcherLabels} collapsed={collapsed} />
        )}
        bottomBar={
          <BottomNav
            label={t("shell.navigation")}
            link={link}
            items={[nav("dashboard", t("nav.dashboard"), Home), nav("transactions", t("nav.transactions"), ListOrdered, true), nav("reports", t("nav.reports"), TrendingUp), nav("more", t("nav.more"), Ellipsis)]}
            action={canWrite ? { label: t("form.quickTitle"), icon: Plus, onClick: () => setQuick(true), testId: "bottom-add" } : undefined}
          />
        }
      >
        <Routes>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="transactions/new" element={<AddTransaction kind="expense" />} />
          <Route path="transfer" element={<AddTransaction kind="transfer" />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:accountId" element={<AccountDetail />} />
          <Route path="debts" element={<Debts />} />
          <Route path="debts/:debtId" element={<DebtDetail />} />
          <Route path="installments/:planId" element={<InstallmentDetail />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="savings" element={<Savings />} />
          <Route path="savings/:goalId" element={<SavingsDetail />} />
          <Route path="reports" element={<Reports />} />
          <Route path="categories" element={<Categories />} />
          <Route path="workspace" element={<WorkspacePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="more" element={<More />} />
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="*" element={<PageMessage compact>{t("common.notFound")}</PageMessage>} />
        </Routes>
      </AppShell>
      {canWrite ? <QuickAdd open={quick} onOpenChange={setQuick} /> : null}
      <CreateFamilyDialog
        api={wsApi}
        labels={labels}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(w) => {
          setCreating(false);
          ws.reload();
          ws.select(w.id);
        }}
      />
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
        {error ? t("common.somethingWrong") : t("workspace.notFound")} <NavLink to="/" className="underline">{t("workspace.goHome")}</NavLink>
      </PageMessage>
    );
  }
  // keyed by the workspace: nothing of the previous one (data, drafts, filters) stays on screen
  return (
    <FinanceProvider key={workspaceId} workspace={active}>
      <Shell />
    </FinanceProvider>
  );
}

/** / opens the workspace used last, or the personal one. */
function Landing() {
  const { workspaces, loading } = useWorkspace();
  const { user } = useAuth();
  if (loading) return <Loading />;
  const w = defaultWorkspace(workspaces, user?.sub ? lastWorkspace(user.sub) : undefined);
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
    empty: t("common.empty"),
    close: t("common.close"),
    loadMore: t("common.loadMore"),
    none: t("common.none"),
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
        <Can route="workspace.use" fallback={<PageMessage>{t("common.notAllowed")}</PageMessage>}>
          <Frame />
        </Can>
      </UiMessagesProvider>
    </RequireAuth>
  );
}
