import { AccountMenu, Can, HeaderNotifications, RequireAuth, useAuth } from "@huponx/auth-client";
import { errorMessage } from "./lib/errors";
import { AppShell, Button, PageMessage, systemStyleOf, UiMessagesProvider, useSystemStyle } from "@huponx/ui-kit";
import type {
  Crumb,
  SystemStyleReply,
  NavItem,
  ShellLabels,
  ShellLink,
} from "@huponx/ui-kit";
import {
  BookMarked,
  GraduationCap,
  Search,
  Settings as SettingsIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { LANGUAGE_STORAGE_KEY, languages } from "./i18n";
import { DictLogo } from "./Logo";
import { Lookup, LookupMemoProvider } from "./pages/Lookup";
import { RegistryProvider } from "./lib/registry";
import { SettingsProvider } from "./lib/settings";
import { RemovePrompt } from "./RemovePrompt";
import { Review } from "./pages/Review";
import { Saved } from "./pages/Saved";
import { Settings } from "./pages/Settings";
import { ROUTES } from "./authz";

// NavLink of React Router fits the link of the shell
const link = NavLink as unknown as ShellLink;

/** Applies the style the administrator picked for the whole system (the cached one is used until it arrives). */
function SystemStyle() {
  const { client } = useAuth();
  useSystemStyle(() =>
    client.api<SystemStyleReply>("GET", "/api/ui-style").then(systemStyleOf),
  );
  return null;
}

function Shell() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { pathname } = useLocation();

  // the menu only shows what the user may use; the gateway checks the permission again
  const items: NavItem[] = [];
  if (can(ROUTES.listSaved)) {
    items.push({
      to: "/",
      label: t("nav.lookup"),
      icon: Search,
      end: true,
      testId: "nav-lookup",
    });
    items.push({
      to: "/saved",
      label: t("nav.saved"),
      icon: BookMarked,
      testId: "nav-saved",
    });
    items.push({
      to: "/review",
      label: t("nav.review"),
      icon: GraduationCap,
      testId: "nav-review",
    });
  }

  // pinned to the bottom of the sidebar, like the admin app
  const bottomItems: NavItem[] = can(ROUTES.listSaved)
    ? [
        {
          to: "/settings",
          label: t("nav.settings"),
          icon: SettingsIcon,
          testId: "nav-settings",
        },
      ]
    : [];

  const breadcrumbs: Crumb[] = [
    { label: t("nav.home"), to: pathname === "/" ? undefined : "/" },
    ...(pathname === "/saved" ? [{ label: t("nav.saved") }] : []),
    ...(pathname === "/review" ? [{ label: t("nav.review") }] : []),
    ...(pathname === "/settings" ? [{ label: t("nav.settings") }] : []),
  ];

  const labels: ShellLabels = {
    navigation: t("shell.navigation"),
    collapse: t("shell.collapse"),
    expand: t("shell.expand"),
    openMenu: t("shell.openMenu"),
    closeMenu: t("shell.closeMenu"),
    backToTop: t("shell.backToTop"),
    breadcrumb: t("shell.breadcrumb"),
    theme: {
      group: t("shell.theme.group"),
      light: t("shell.theme.light"),
      dark: t("shell.theme.dark"),
      system: t("shell.theme.system"),
    },
  };

  const denied = <PageMessage>{t("common.notAllowed")}</PageMessage>;
  return (
    <SettingsProvider>
      <RegistryProvider>
        <RemovePrompt />
        <LookupMemoProvider>
          <AppShell
            pageKey={pathname}
            brand={t("shell.brand")}
            logo={<DictLogo />}
            items={items}
            bottomItems={bottomItems}
            breadcrumbs={breadcrumbs}
            link={link}
            labels={labels}
            userMenu={<AccountMenu languages={languages} languageStorageKey={LANGUAGE_STORAGE_KEY} portalUrl={window.__env__?.PORTAL_URL} settings={can(ROUTES.listSaved) ? { to: "/settings", labelKey: "nav.settings" } : undefined} />} notifications={<HeaderNotifications />}
          >
            <Routes>
              <Route
                path="/"
                element={
                  <Can route={ROUTES.listSaved} fallback={denied}>
                    <Lookup />
                  </Can>
                }
              />
              <Route
                path="/saved"
                element={
                  <Can route={ROUTES.listSaved} fallback={denied}>
                    <Saved />
                  </Can>
                }
              />
              <Route
                path="/review"
                element={
                  <Can route={ROUTES.listSaved} fallback={denied}>
                    <Review />
                  </Can>
                }
              />
              <Route
                path="/settings"
                element={
                  <Can route={ROUTES.listSaved} fallback={denied}>
                    <Settings />
                  </Can>
                }
              />
              <Route
                path="*"
                element={<PageMessage>{t("common.notFound")}</PageMessage>}
              />
            </Routes>
          </AppShell>
        </LookupMemoProvider>
      </RegistryProvider>
    </SettingsProvider>
  );
}

export function App() {
  const { t } = useTranslation();
  // ErrorAlert shows the error the way the pages of the app do (`errorMessage`)
  const messages = { apiError: (e: unknown) => errorMessage(e, t), saving: t("common.autoSaving"), saved: t("common.autoSaved") };
  return (
    <RequireAuth
      loading={<PageMessage>{t("common.signingIn")}</PageMessage>}
      signingOut={<PageMessage>{t("common.signingOut")}</PageMessage>}
      error={({ message, retry }) => (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <p>{message}</p>
          <Button onClick={retry}>{t("common.tryAgain")}</Button>
        </div>
      )}
    >
      <UiMessagesProvider value={messages}>
        <SystemStyle />
        <Shell />
      </UiMessagesProvider>
    </RequireAuth>
  );
}
