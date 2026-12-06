import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
const READ = ["workspace:workspace:read", "billing:bill:read"];
const WRITE = [...READ, "billing:bill:write", "billing:template:write"];
const INTEGRATE = [...WRITE, "integration:connection:use"];

// as protojson sends it: camelCase, int64 as a string, codes as lowercase strings
const bill = {
  id: "b1",
  direction: "payable",
  name: "Electricity",
  counterparty: "EVN",
  visibility: "shared",
  ownerId: "ann",
  assigneeId: "ann",
  currency: "VND",
  expectedMinor: "1000000",
  amountMinor: "900000",
  paidMinor: "300000",
  remainingMinor: "600000",
  issuedOn: "2026-11-25",
  dueOn: "2026-12-20",
  lifecycle: "active",
  status: "partially_paid",
  discountMinor: "100000",
  version: "3",
  canWrite: true,
};

function setup(opts: { perms?: string[]; path?: string; locale?: string } = {}) {
  const perms = opts.perms ?? WRITE;
  const me: Me = { sub: "ann", roles: ["member"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const calls: Call[] = [];
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = new URL(String(url));
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      const c: Call = { method: init?.method ?? "GET", path: u.pathname + u.search, body };
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
      if (u.pathname === "/auth/me") return json(me);
      calls.push(c);
      if (u.pathname === "/api/ui-style") return json({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } });
      if (u.pathname === "/api/me") return json({ user: { name: "Ann", locale: opts.locale ?? "en", theme: "light" } });
      if (u.pathname === "/api/workspaces") return json({ workspaces: WORKSPACES });
      if (u.pathname === "/api/integration/providers")
        return json({
          providers: [
            {
              id: "evn",
              name: "EVN",
              enabled: true,
              fields: [
                { key: "username", label: "Username" },
                { key: "password", label: "Password", secret: true },
              ],
            },
          ],
        });
      if (u.pathname.startsWith("/api/integration/workspaces/") && u.pathname.endsWith("/connections")) {
        return json(c.method === "GET" ? { connections: [{ id: "c1", providerId: "evn", providerName: "EVN", label: "Home power", status: "error", lastErrorReason: "auth_failed", consumers: ["bill"] }] } : { connection: { id: "c2" } });
      }
      if (u.pathname.startsWith("/api/workspaces/f1/members")) return json({ members: [{ userId: "ann", email: "ann@x.co", displayName: "Ann", role: "WORKSPACE_ROLE_OWNER" }] });
      if (u.pathname.startsWith("/api/finance/workspaces/")) {
        if (u.pathname.endsWith("/accounts")) return json({ accounts: [{ id: "a1", name: "Wallet", type: "ACCOUNT_TYPE_CASH", currency: "VND", canWrite: true, version: "1" }] });
        if (u.pathname.endsWith("/categories")) return json({ categories: [{ id: "c1", name: "Electricity", kind: "CATEGORY_KIND_EXPENSE", version: "1" }] });
        return json({});
      }
      const p = u.pathname.replace(/^\/api\/billing\/workspaces\/[^/]+/, "");
      if (p === "/settings") return json({ settings: { timezone: "Asia/Ho_Chi_Minh" } });
      if (p === "/overview")
        return json({ month: "2026-12", payable: [{ currency: "VND", totalMinor: "900000", paidMinor: "300000", remainingMinor: "600000", overdueMinor: "0", billCount: "1" }], receivable: [], upcoming: [bill], today: "2026-12-02" });
      if (p === "/bills") return json({ bills: [bill] });
      if (p === "/bills/b1") return json({ bill, payments: [], adjustments: [], operations: [] });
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

describe("bill app", () => {
  it("opens the personal workspace on the dashboard and reads the month from the gateway", async () => {
    const { calls } = setup();
    expect(await screen.findByText("Due soon")).toBeTruthy();
    expect(screen.getByTestId("where")).toHaveTextContent("/w/p1/dashboard");
    expect(calls.some((c) => c.method === "GET" && c.path.startsWith("/api/billing/workspaces/p1/overview"))).toBe(true);
    // int64 strings read as numbers: 900000 - 300000 left
    const upcoming = await screen.findByTestId("upcoming");
    expect(within(upcoming).getByText("Electricity")).toBeTruthy();
    expect(within(upcoming).getByText(/600,000/)).toBeTruthy();
    expect(within(upcoming).getByTestId("status-badge")).toHaveTextContent("Partly paid");
  });

  it("lists the pages in the menu", async () => {
    setup({ path: "/w/p1/bills" });
    const nav = await screen.findAllByRole("link", { name: "Calendar" });
    expect(nav.length).toBeGreaterThan(0);
    for (const name of ["Dashboard", "Bills", "Recurring", "Reports", "Workspace", "Settings"]) expect(screen.getAllByRole("link", { name }).length).toBeGreaterThan(0);
  });

  it("opens the More page with the pages that are not in the bottom bar", async () => {
    setup({ path: "/w/p1/more" });
    expect(await screen.findByRole("heading", { name: "More" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Workspace" }).length).toBeGreaterThan(1);
  });

  it("shows the members page of the shared workspace component", async () => {
    setup({ path: "/w/f1/workspace" });
    expect(await screen.findByRole("heading", { name: "Home" })).toBeTruthy();
    expect(await screen.findByText("ann@x.co")).toBeTruthy();
  });

  it("opens a bill from its line", async () => {
    setup({ path: "/w/p1/bills" });
    await userEvent.setup().click(within(await screen.findByTestId("bill-list")).getByText("Electricity"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/w/p1/bills/b1"));
    expect(await screen.findByTestId("bill-info")).toBeTruthy();
  });

  it("shows nothing of the bills without the permission to read them", async () => {
    setup({ perms: ["workspace:workspace:read"], path: "/w/p1/bills" });
    expect(await screen.findByText("You are not allowed to see this page.")).toBeTruthy();
    expect(screen.queryByTestId("bill-list")).toBeNull();
  });

  it("hides the buttons that write without the permission to write", async () => {
    setup({ perms: READ, path: "/w/p1/bills" });
    await screen.findByTestId("bill-list");
    expect(screen.queryByRole("button", { name: "New bill" })).toBeNull();
    expect(screen.queryByTestId("quick-add")).toBeNull();
  });

  it("speaks the language of the account", async () => {
    setup({ locale: "vi", path: "/w/p1/dashboard" });
    expect(await screen.findByText("Sắp đến hạn")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Hóa đơn" }).length).toBeGreaterThan(0);
  });
});

describe("integrations", () => {
  it("hides the menu item without the permission to use integrations", async () => {
    setup({ path: "/w/p1/bills" });
    await screen.findByTestId("bill-list");
    expect(screen.queryByRole("link", { name: "Integrations" })).toBeNull();
  });

  it("lists the page in the menu and the More page for who may use it", async () => {
    setup({ perms: INTEGRATE, path: "/w/p1/more" });
    expect(await screen.findByRole("heading", { name: "More" })).toBeTruthy();
    // the sidebar and the tile
    expect(screen.getAllByRole("link", { name: "Integrations" }).length).toBeGreaterThan(1);
  });

  it("does not serve the page without the permission", async () => {
    const { calls } = setup({ path: "/w/p1/integrations" });
    expect(await screen.findByText("You are not allowed to see this page.")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/api/integration"))).toBe(false);
  });

  it("shows the connections of the workspace and the reason of an error", async () => {
    const { calls } = setup({ perms: INTEGRATE, path: "/w/p1/integrations" });
    expect(await screen.findByText("Home power")).toBeTruthy();
    expect(screen.getByTestId("status-chip")).toHaveTextContent("Error");
    expect(screen.getByText(/The provider rejected the login/)).toBeTruthy();
    expect(calls.some((c) => c.method === "GET" && c.path === "/api/integration/workspaces/p1/connections")).toBe(true);
  });

  it("connects an account for the bill app with its settings", async () => {
    const { calls } = setup({ perms: INTEGRATE, path: "/w/f1/integrations" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Connect an account" }));
    await user.click(screen.getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "EVN" }));
    await user.type(screen.getByLabelText(/^Username/), "ann");
    await user.type(screen.getByLabelText(/^Password/), "s3cret!");
    await user.click(screen.getByRole("combobox", { name: "Kind" }));
    await user.click(await screen.findByRole("option", { name: "To collect" }));
    // the Finance account the payment form offers first for the bills of this connection
    await user.click(screen.getByRole("combobox", { name: "Default payment account" }));
    await user.click(await screen.findByRole("option", { name: "Wallet · VND" }));
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/api/integration/workspaces/f1/connections")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({
      providerId: "evn",
      label: "EVN",
      values: { username: "ann", password: "s3cret!" },
      consumers: ["bill"],
      consumerSettingsJson: JSON.stringify({ bill: { direction: "receivable", visibility: "shared", assigneeId: "ann", financeCategoryId: "", financeAccountId: "a1" } }),
    });
    await waitFor(() => expect(document.body.innerHTML).not.toContain("s3cret!"));
  });
});

describe("user menu", () => {
  it("links back to the portal when PORTAL_URL is configured", async () => {
    window.__env__ = { API_BASE: "https://api.example.com", PORTAL_URL: "https://example.com" };
    setup();
    await userEvent.setup().click(await screen.findByRole("button", { name: "User menu" }));
    expect(await screen.findByRole("menuitem", { name: "Back to the portal" })).toHaveAttribute("href", "https://example.com/");
  });
});
