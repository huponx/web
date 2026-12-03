import { render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@huponx/ui-kit";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import type { ReactNode } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { AccountMenu } from "./account-menu";
import { createClient } from "./client";
import type { Me } from "./client";
import { HeaderNotifications } from "./header-notifications";
import { AuthProvider } from "./react";

// jsdom has no pointer capture or layout, which the menus of Radix ask for
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => undefined;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const languages = [
  { code: "en", label: "English" },
  { code: "vi", label: "Tiếng Việt" },
];
const resources = {
  en: { translation: { shell: { userMenu: "User menu", portal: "Back to the portal", language: "Language", signOut: "Sign out" }, nav: { settings: "Settings" } } },
};

function setup(ui: ReactNode, opts: { allowed?: string[] } = {}) {
  const calls: { method: string; path: string; body?: string }[] = [];
  const me: Me = { sub: "u1", name: "Ann Lee", roles: [], scopes: [], perms: [], allowed: opts.allowed ?? [], amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (input, init) => {
      const url = new URL(String(input));
      calls.push({ method: init?.method ?? "GET", path: url.pathname, body: typeof init?.body === "string" ? init.body : undefined });
      if (url.pathname === "/auth/me") return new Response(JSON.stringify(me), { status: 200 });
      if (url.pathname === "/api/me") return new Response(JSON.stringify({ user: { name: "Ann Lee", locale: "en", theme: "" } }), { status: 200 });
      return new Response("{}", { status: 200 });
    },
    navigate: () => undefined,
    href: () => "https://app.example.com/",
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  });
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources, interpolation: { escapeValue: false } });
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider client={client}>{ui}</AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    </I18nextProvider>,
  );
  return { calls, i18n };
}

describe("AccountMenu", () => {
  it("names the user as the account does, and offers the portal, the settings, the language and Sign out", async () => {
    setup(<AccountMenu languages={languages} languageStorageKey="lang" portalUrl="https://portal.example.com" settings={{ to: "/settings", labelKey: "nav.settings" }} />);
    expect(await screen.findByText("Ann Lee")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "User menu" }));
    expect(screen.getByRole("menuitem", { name: "Back to the portal" }).getAttribute("href")).toContain("https://portal.example.com");
    expect(screen.getByRole("menuitem", { name: "Settings" }).getAttribute("href")).toBe("/settings");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeTruthy();
  });

  it("has no way back without a portal address, and no settings item without one", async () => {
    setup(<AccountMenu languages={languages} languageStorageKey="lang" />);
    await userEvent.click(await screen.findByRole("button", { name: "User menu" }));
    expect(screen.queryByRole("menuitem", { name: "Back to the portal" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Settings" })).toBeNull();
  });

  it("changes the language at once and tells the account", async () => {
    const { calls } = setup(<AccountMenu languages={languages} languageStorageKey="lang" />);
    await userEvent.click(await screen.findByRole("button", { name: "User menu" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Language/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Tiếng Việt" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.path === "/api/me" && c.body?.includes('"locale":"vi"'))).toBe(true));
  });
});

describe("HeaderNotifications", () => {
  it("shows nothing, and reads nothing, for a user the gateway lists no notifications for", async () => {
    const { calls } = setup(<HeaderNotifications />);
    await waitFor(() => expect(calls.some((c) => c.path === "/auth/me")).toBe(true));
    expect(screen.queryByRole("button")).toBeNull();
    expect(calls.some((c) => c.path === "/api/notifications")).toBe(false);
  });
});
