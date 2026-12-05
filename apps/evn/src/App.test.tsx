import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { App } from "./App";
import i18n from "./i18n";
import { allowedOf } from "./test-rules";

interface Call {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

const WORKSPACES = [
  { id: "p1", kind: "WORKSPACE_KIND_PERSONAL", role: "WORKSPACE_ROLE_OWNER", memberCount: 1 },
  { id: "f1", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_OWNER", memberCount: 2 },
];
const READ = ["workspace:workspace:read"];
const USE = [...READ, "integration:connection:use"];

// as protojson sends it: camelCase, the payload of a record is a JSON text
const usage = (date: string, quantity: number) => ({ id: date, connectionId: "c1", kind: "usage", externalKey: date, payloadJson: JSON.stringify({ meterId: "m1", granularity: "day", periodStart: date, quantity, unit: "kWh" }) });

function setup(opts: { perms?: string[]; path?: string; connections?: unknown[] } = {}) {
  const perms = opts.perms ?? USE;
  const me: Me = { sub: "ann", roles: ["member"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const calls: Call[] = [];
  const connections = opts.connections ?? [{ id: "c1", providerId: "evn", providerName: "EVN", label: "Home power", status: "active", consumers: ["evn"] }];
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = new URL(String(url));
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      calls.push({ method: init?.method ?? "GET", path: u.pathname + u.search, body });
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
      if (u.pathname === "/auth/me") return json(me);
      if (u.pathname === "/api/ui-style") return json({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } });
      if (u.pathname === "/api/me") return json({ user: { name: "Ann", locale: "en", theme: "light" } });
      if (u.pathname === "/api/workspaces") return json({ workspaces: WORKSPACES });
      if (u.pathname === "/api/integration/providers") return json({ providers: [{ id: "evn", name: "EVN", enabled: true, kinds: ["usage"], category: "electricity", fields: [] }] });
      if (u.pathname.endsWith("/records")) return json({ records: [usage("2026-12-01", 5)], nextPageToken: "" });
      if (u.pathname.startsWith("/api/integration/workspaces/") && u.pathname.endsWith("/connections")) return json({ connections });
      if (u.pathname.startsWith("/api/workspaces/f1/members")) return json({ members: [{ userId: "ann", email: "ann@x.co", displayName: "Ann", role: "WORKSPACE_ROLE_OWNER" }] });
      return json({});
    },
    navigate: () => undefined,
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  });
  render(
    <ThemeProvider>
      <StyleProvider>
        <AuthProvider client={client}>
          <MemoryRouter initialEntries={[opts.path ?? "/"]}>
            <App />
            <Where />
          </MemoryRouter>
        </AuthProvider>
      </StyleProvider>
    </ThemeProvider>,
  );
  return { calls };
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

afterEach(async () => {
  delete window.__env__;
  await i18n.changeLanguage("en");
});

describe("evn app", () => {
  it("opens the personal workspace on the overview and reads the usage of its account from the gateway", async () => {
    const { calls } = setup();
    expect(await screen.findByText("This month so far")).toBeTruthy();
    expect(screen.getByTestId("where")).toHaveTextContent("/w/p1/overview");
    expect(calls.some((c) => c.method === "GET" && c.path === "/api/integration/workspaces/p1/connections")).toBe(true);
    const records = calls.find((c) => c.path.includes("/connections/c1/records"));
    expect(records?.path).toContain("kind=usage");
    expect(records?.path).toContain("granularity=day");
    expect(records?.path).toContain("pageSize=500");
  });

  it("lists the pages in the menu", async () => {
    setup({ path: "/w/p1/months" });
    await screen.findByRole("heading", { name: "Months" });
    for (const name of ["Overview", "Months", "Forecast", "Accounts", "Workspace", "Settings"]) expect(screen.getAllByRole("link", { name }).length).toBeGreaterThan(0);
  });

  it("opens the More page with the pages that are not in the bottom bar", async () => {
    setup({ path: "/w/p1/more" });
    expect(await screen.findByRole("heading", { name: "More" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Accounts" }).length).toBeGreaterThan(1);
  });

  it("opens the forecast", async () => {
    setup({ path: "/w/p1/forecast" });
    expect(await screen.findByText("Projected for the month")).toBeTruthy();
  });

  it("shows the accounts page", async () => {
    setup({ path: "/w/p1/accounts" });
    expect(await screen.findByText("Home power")).toBeTruthy();
  });

  it("shows the settings page", async () => {
    setup({ path: "/w/p1/settings" });
    expect(await screen.findByLabelText("VAT (%)")).toBeTruthy();
  });

  it("shows the members page of the shared workspace component", async () => {
    setup({ path: "/w/f1/workspace" });
    expect(await screen.findByRole("heading", { name: "Home" })).toBeTruthy();
    expect(await screen.findByText("ann@x.co")).toBeTruthy();
  });

  it("sends the user without an account to the Accounts page from the overview", async () => {
    setup({ connections: [] });
    expect(await screen.findByRole("link", { name: "Go to Accounts" })).toHaveAttribute("href", "/w/p1/accounts");
  });

  it("is not for a user who may not use integrations: nothing is read", async () => {
    const { calls } = setup({ perms: READ, path: "/w/p1/overview" });
    expect(await screen.findByText("You are not allowed to see this page.")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/api/integration/"))).toBe(false);
    expect(screen.queryByText("This month so far")).toBeNull();
  });

  it("is not for a user who may not read workspaces", async () => {
    setup({ perms: [] });
    expect(await screen.findByText("You are not allowed to see this page.")).toBeTruthy();
  });

  it("says the page is not found", async () => {
    setup({ path: "/w/p1/nothing" });
    expect(await screen.findByText("Page not found.")).toBeTruthy();
  });

  it("speaks Vietnamese when the language is chosen", async () => {
    await i18n.changeLanguage("vi");
    setup({ path: "/w/p1/overview" });
    await waitFor(() => expect(screen.getAllByText("Tổng quan").length).toBeGreaterThan(0));
  });
});
