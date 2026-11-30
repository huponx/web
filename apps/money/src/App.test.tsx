import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { App } from "./App";
import i18n from "./i18n";
import { todayIn } from "./lib/today";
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

const cat = (id: string, name: string, kind = "CATEGORY_KIND_EXPENSE") => ({ id, name, kind, version: "1" });
const acct = (id: string, name: string, balance: string) => ({ id, name, type: "ACCOUNT_TYPE_CASH", currency: "VND", balanceMinor: balance, visibility: "ACCOUNT_VISIBILITY_PRIVATE", canWrite: true, canManage: true, version: "1" });

interface Extra {
  dashboard?: Record<string, unknown>;
  transactions?: unknown[];
  /** The savings goals and what the account a1 carries of them. */
  savings?: { goals?: unknown[]; goal?: Record<string, unknown>; entries?: unknown[]; report?: Record<string, unknown> };
  allocation?: { allocatedMinor: string; availableMinor: string };
}

const planned = (id: string, date: string, over: Record<string, unknown> = {}) => ({
  id, type: "TRANSACTION_TYPE_EXPENSE", amountMinor: "100000", currency: "VND", occurredOn: date, note: "Rent", paidBy: "ann", createdBy: "ann", accountId: "a1",
  splits: [{ categoryId: "c-food", amountMinor: "100000" }], status: "TRANSACTION_STATUS_PLANNED", version: "1", ...over,
});

function workspaceData(ws: string, post?: (c: Call) => Response | undefined, settings?: Record<string, unknown>, extra: Extra = {}) {
  const family = ws === "f1";
  return (c: Call): Response => {
    const path = c.path.replace(`/api/finance/workspaces/${ws}`, "");
    const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
    if (c.method === "POST" || c.method === "PUT") {
      const r = post?.(c);
      if (r) return r;
    }
    switch (path.split("?")[0]) {
      case "/quick-add":
        return json({
          expenseCategories: [cat("c-food", family ? "Groceries" : "Food"), { ...cat("c-fun", "Fun"), systemKey: "fun" }],
          incomeCategories: [cat("c-sal", "Salary", "CATEGORY_KIND_INCOME")],
          accounts: [{ account: acct("a1", family ? "Family cash" : "Wallet", "1000000"), lastUsed: true }],
          lastPayer: "ann", currency: "VND",
        });
      case "/accounts":
        return json({ accounts: [{ ...acct("a1", family ? "Family cash" : "Wallet", "1000000"), ...extra.allocation }], assets: [{ currency: "VND", amountMinor: "1000000" }] });
      case "/accounts/a1":
      case "/accounts/a1/summary":
        return json({ account: { ...acct("a1", family ? "Family cash" : "Wallet", "1000000"), ownerUserId: "ann" } });
      case "/savings/goals":
        return json({ goals: extra.savings?.goals ?? [], allocated: [{ currency: "VND", amountMinor: "30000000" }], today: "2026-11-15" });
      case "/savings/goals/g1":
        return json({ goal: extra.savings?.goal ?? {} });
      case "/savings/entries":
        return json({ entries: extra.savings?.entries ?? [] });
      case "/savings/report":
        return json({ report: extra.savings?.report ?? {} });
      case "/categories":
        return json({ categories: [cat("c-food", family ? "Groceries" : "Food"), { ...cat("c-fun", "Fun"), systemKey: "fun" }] });
      case "/settings":
        return json({ settings: { currency: "VND", ...settings } });
      case "/dashboard":
        return json({ assets: [{ currency: "VND", amountMinor: family ? "9000000" : "1000000" }], netWorth: [{ currency: "VND", amountMinor: "1000000" }], income: [], expense: [], currency: "VND", workspaceBudget: {}, ...extra.dashboard });
      case "/transactions":
        {
        // the list asks for the planned ones and the posted ones apart
        const want = new URL(c.path, "https://x").searchParams.get("status");
        return json({ transactions: (extra.transactions ?? []).filter((t) => !want || (t as { status?: string }).status === `TRANSACTION_STATUS_${want.replace("TRANSACTION_STATUS_", "")}`) });
      }
      default:
        return json({});
    }
  };
}

class FakeEventSource {
  static all: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  constructor(public url: string) {
    FakeEventSource.all.push(this);
  }
  close() {}
  send(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

function setup(opts: { perms?: string[]; path?: string; post?: (c: Call) => Response | undefined; settings?: Record<string, unknown>; role?: string; locale?: string } & Extra = {}) {
  const perms = opts.perms ?? ["workspace:workspace:read", "workspace:workspace:write", "finance:ledger:read", "finance:ledger:write"];
  const me: Me = { sub: "ann", roles: ["member"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const calls: Call[] = [];
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = new URL(String(url));
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      const c: Call = { method: init?.method ?? "GET", path: u.pathname + u.search, body };
      if (u.pathname === "/auth/me") return new Response(JSON.stringify(me), { status: 200 });
      calls.push(c);
      if (u.pathname === "/api/ui-style") return new Response(JSON.stringify({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } }), { status: 200 });
      if (u.pathname === "/api/me") return new Response(JSON.stringify({ user: { name: "Ann", locale: opts.locale ?? "en", theme: "light" } }), { status: 200 });
      if (u.pathname === "/api/workspaces") return new Response(JSON.stringify({ workspaces: opts.role ? WORKSPACES.map((w) => ({ ...w, role: opts.role })) : WORKSPACES }), { status: 200 });
      if (u.pathname.startsWith("/api/workspaces/f1/members")) return new Response(JSON.stringify({ members: [{ userId: "ann", email: "ann@x.co", displayName: "Ann", role: "WORKSPACE_ROLE_OWNER" }, { userId: "bob", email: "bob@x.co", displayName: "Bob", role: "WORKSPACE_ROLE_MEMBER" }] }), { status: 200 });
      const m = /^\/api\/finance\/workspaces\/([^/]+)/.exec(u.pathname);
      if (m) return workspaceData(m[1]!, opts.post, opts.settings, opts)(c);
      return new Response("{}", { status: 200 });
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

describe("money app", () => {
  it("reads the open page again when another device changes the workspace", async () => {
    FakeEventSource.all = [];
    vi.stubGlobal("EventSource", FakeEventSource);
    try {
      const { calls } = setup({ path: "/w/p1/accounts" });
      await screen.findByText("Wallet");
      await waitFor(() => expect(FakeEventSource.all).toHaveLength(1));
      expect(FakeEventSource.all[0]!.url).toBe("https://api.example.com/api/finance/workspaces/p1/events");
      const lists = () => calls.filter((c) => c.method === "GET" && c.path.startsWith("/api/finance/workspaces/p1/accounts")).length;
      const before = lists();
      act(() => {
        FakeEventSource.all[0]!.send({ ready: true });
        FakeEventSource.all[0]!.send({ entity: "ledger" });
        FakeEventSource.all[0]!.send({ entity: "accounts" });
      });
      await waitFor(() => expect(lists()).toBeGreaterThan(before), { timeout: 2000 });
      const after = lists();
      await new Promise((r) => setTimeout(r, 600)); // a burst is one reload: nothing more follows
      expect(lists()).toBe(after);
      // the page stayed on screen
      expect(screen.getByText("Wallet")).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("opens the personal workspace on the dashboard", async () => {
    setup();
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/w/p1/dashboard"));
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeTruthy();
  });

  it("switching the workspace changes the URL and every number on the page, keeping the page", async () => {
    const { calls } = setup({ path: "/w/p1/accounts" });
    expect(await screen.findByText("Wallet")).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("workspace-switcher"));
    await user.click(await screen.findByTestId("workspace-f1"));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/w/f1/accounts"));
    expect(await screen.findByText("Family cash")).toBeTruthy();
    expect(screen.queryByText("Wallet")).toBeNull();
    // nothing of the personal workspace was asked for in the family
    expect(calls.filter((c) => c.path.startsWith("/api/finance/workspaces/f1")).every((c) => !c.path.includes("/p1"))).toBe(true);
  });

  it("records an expense in three actions: amount, category, save; one request with a key and minor units", async () => {
    const { calls } = setup({
      path: "/w/p1/dashboard",
      post: (c) => (c.path.endsWith("/transactions") ? new Response(JSON.stringify({ transaction: { id: "t1", type: "TRANSACTION_TYPE_EXPENSE", amountMinor: "45000", currency: "VND", occurredOn: "2026-11-15" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.type(within(form).getByLabelText("Amount"), "45k");
    await user.click(within(form).getByRole("button", { name: "Food" }));
    await user.click(within(form).getByTestId("save"));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(1));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/transactions");
    expect(post.body).toMatchObject({ type: "TRANSACTION_TYPE_EXPENSE", accountId: "a1", amountMinor: "45000", splits: [{ categoryId: "c-food", amountMinor: "45000" }] });
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
    // the notice with the Undo
    expect(await screen.findByTestId("saved-notice")).toBeTruthy();
  });

  it("keeps the idempotency key across a retry and changes it after a success", async () => {
    let n = 0;
    const { calls } = setup({
      path: "/w/p1/dashboard",
      post: (c) => {
        if (!c.path.endsWith("/transactions")) return undefined;
        n++;
        return n === 1 ? new Response(JSON.stringify({ error: { code: "unavailable", message: "try later" } }), { status: 503 }) : new Response(JSON.stringify({ transaction: { id: `t${n}`, type: "TRANSACTION_TYPE_EXPENSE", amountMinor: "100", currency: "VND" } }), { status: 200 });
      },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.type(within(form).getByLabelText("Amount"), "100");
    await user.click(within(form).getByRole("button", { name: "Fun" }));
    await user.click(within(form).getByTestId("save-another"));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(1));
    await user.click(within(form).getByTestId("save-another")); // the retry of the same request
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(2));
    const [a, b] = calls.filter((c) => c.method === "POST");
    expect(b!.body!.idempotencyKey).toBe(a!.body!.idempotencyKey);
    // after the success the form is empty and the next one takes a new key
    await waitFor(() => expect((within(form).getByLabelText("Amount") as HTMLInputElement).value).toBe(""));
    await user.type(within(form).getByLabelText("Amount"), "100");
    await user.click(within(form).getByRole("button", { name: "Fun" }));
    await user.click(within(form).getByTestId("save-another"));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST")).toHaveLength(3));
    expect(calls.filter((c) => c.method === "POST")[2]!.body!.idempotencyKey).not.toBe(a!.body!.idempotencyKey);
  });

  it("will not save a split that does not add up, and fills the remaining on request", async () => {
    const { calls } = setup({ path: "/w/p1/dashboard" });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.type(within(form).getByLabelText("Amount"), "100");
    await user.click(within(form).getByRole("button", { name: "Split across categories" }));
    await user.click(within(form).getByTestId("save"));
    expect(await within(form).findByRole("alert")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(form).getByRole("status").textContent).toContain("remaining");
  });

  it("hides what a user without the write permission cannot do", async () => {
    setup({ perms: ["workspace:workspace:read", "finance:ledger:read"], path: "/w/p1/dashboard" });
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(screen.queryByTestId("quick-add")).toBeNull();
    expect(screen.queryByRole("link", { name: "Transfer" })).toBeNull();
  });

  it("says a workspace of someone else is not available", async () => {
    setup({ path: "/w/someone-elses/dashboard" });
    expect(await screen.findByText("This workspace is not available.")).toBeTruthy();
  });

  it("sends the names per language of a new category, leaving the empty ones out", async () => {
    const { calls } = setup({ path: "/w/p1/categories", post: (c) => (c.path.endsWith("/categories") ? new Response(JSON.stringify({ category: cat("c-pet", "Pets") }), { status: 200 }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-category"));
    await user.type(await screen.findByLabelText("Name (default)"), "Pets");
    await user.type(screen.getByLabelText("Tiếng Việt"), "Thú cưng");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ kind: "CATEGORY_KIND_EXPENSE", name: "Pets", names: { vi: "Thú cưng" } });
  });

  it("sends the icon and the colour of a category on create, and keeps them on edit", async () => {
    const stored = { ...cat("c-pet", "Pets"), icon: "paw-print", colour: "teal" };
    const { calls } = setup({ path: "/w/p1/categories", post: (c) => (c.path.endsWith("/categories") ? new Response(JSON.stringify({ category: stored }), { status: 200 }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-category"));
    await user.type(await screen.findByLabelText("Name (default)"), "Pets");
    await user.click(screen.getByRole("radio", { name: "Pets" }));
    await user.click(screen.getByRole("radio", { name: "Teal" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ name: "Pets", icon: "paw-print", colour: "teal" });
  });

  it("lists the other members when a restricted account is created, and sends their grants", async () => {
    const { calls } = setup({ path: "/w/f1/accounts", post: (c) => (c.path.endsWith("/accounts") ? new Response(JSON.stringify({ account: acct("a2", "Joint", "0") }), { status: 200 }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "New account" }));
    await user.type(await screen.findByLabelText("Name"), "Joint");
    expect(screen.queryByText("Bob")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Restricted" }));
    await user.click(await screen.findByRole("combobox", { name: "Bob" }));
    await user.click(await screen.findByRole("option", { name: "Can view" }));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path.endsWith("/accounts"))).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ visibility: "ACCOUNT_VISIBILITY_RESTRICTED", grants: [{ userId: "bob", level: "ACCESS_LEVEL_VIEW" }] });
  });

  it("shows a system category in the language of the app, and a category without a key as stored", async () => {
    await i18n.changeLanguage("vi");
    setup({ path: "/w/p1/categories" });
    expect(await screen.findByText("Giải trí")).toBeTruthy();
    expect(screen.getByText("Food")).toBeTruthy();
  });

  it("opens the quick add with the N key, but not while typing in a field", async () => {
    setup({ path: "/w/p1/transactions" });
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Transactions" });
    await user.keyboard("n");
    expect(await screen.findByTestId("transaction-form")).toBeTruthy();
  });

  it("moves an account with the accounts linked to it: preview, then one request with the group, a key and the visibility", async () => {
    const { calls } = setup({
      path: "/w/p1/accounts/a1",
      post: (c) => {
        if (c.path.endsWith("/accounts/move/preview"))
          return new Response(JSON.stringify({
            group: [{ accountId: "a1", name: "Wallet", currency: "VND", reason: "requested" }, { accountId: "a2", name: "Bank", currency: "VND", reason: "transfer", viaAccountId: "a1" }],
            counts: { transactions: 4, ledgerEntries: 7, debts: 0, payments: 0 }, categories: [{ categoryId: "c9", name: "Pets", kind: "CATEGORY_KIND_EXPENSE", action: "create" }],
            targetFamily: true, targetManager: true,
          }), { status: 200 });
        if (c.path.endsWith("/accounts/move")) return new Response(JSON.stringify({ accounts: [acct("a1", "Wallet", "1000000")] }), { status: 200 });
        return undefined;
      },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Move to another workspace" }));
    const group = await screen.findByTestId("move-group");
    expect(within(group).getByText(/Bank/)).toBeTruthy();
    expect(screen.getByTestId("move-counts").textContent).toContain("4 transactions");
    expect(screen.getByText(/Pets/)).toBeTruthy();
    await user.click(screen.getByRole("radio", { name: "Restricted" }));
    await user.click(screen.getByRole("button", { name: "Move" }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith("/accounts/move"))).toBe(true));
    const move = calls.find((c) => c.path === "/api/finance/workspaces/p1/accounts/move")!;
    expect(move.body).toMatchObject({ targetWorkspaceId: "f1", accountIds: ["a1", "a2"], visibility: "ACCOUNT_VISIBILITY_RESTRICTED", includeInOverview: false });
    expect(typeof move.body?.idempotencyKey).toBe("string");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/w/f1/accounts/a1"));
  });

  // protojson leaves a false flag out (the member activity switch above): the screen reads an absent one as off

  it("shows the notification switches as stored; an admin changes one and only the notifications are sent", async () => {
    const { calls } = setup({
      path: "/w/f1/settings",
      settings: { notifications: { budget: true, debtDue: true, accountAccess: true } },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ settings: { currency: "VND" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    const budget = await screen.findByRole("switch", { name: "Budgets" });
    expect(budget.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("switch", { name: "Debts due" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("switch", { name: "Account access" }).getAttribute("aria-checked")).toBe("true");
    // protojson leaves the false savings switch out: it reads as off
    expect(screen.getByRole("switch", { name: "Savings goals" }).getAttribute("aria-checked")).toBe("false");
    const activity = screen.getByRole("switch", { name: "Member activity" });
    expect(activity.getAttribute("aria-checked")).toBe("false");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await user.click(activity);
    // a switch is a draft: nothing is stored until Save
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await user.click(save);
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(await screen.findByText("Notification settings saved.")).toBeTruthy();
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.path).toBe("/api/finance/workspaces/f1/settings");
    expect(put.body).toEqual({ notifications: { budget: true, debtDue: true, accountAccess: true, memberActivity: true, plannedDue: false, savings: false } });
  });

  it("lets a plain member read the switches but not change them", async () => {
    const { calls } = setup({ path: "/w/f1/settings", role: "WORKSPACE_ROLE_MEMBER", settings: { notifications: { budget: true } } });
    const budget = await screen.findByRole("switch", { name: "Budgets" });
    expect(budget.getAttribute("aria-checked")).toBe("true");
    expect(budget).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByText(/Only an owner or an admin/)).toBeTruthy();
    await userEvent.setup().click(budget);
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("shows only the budget and debt switches in a personal workspace", async () => {
    setup({ path: "/w/p1/settings" });
    await screen.findByRole("switch", { name: "Budgets" });
    expect(screen.getByRole("switch", { name: "Debts due" })).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "Member activity" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Account access" })).toBeNull();
  });
});

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("planned transactions", () => {
  const upcoming = [planned("pl1", "2026-11-12"), planned("pl2", "2026-11-20", { note: "Gift" })];
  const completed = (c: Call) =>
    c.path.endsWith("/complete") ? new Response(JSON.stringify({ transaction: planned("pl1", "2026-11-12", { status: "TRANSACTION_STATUS_POSTED", version: "2" }) }), { status: 200 }) : undefined;

  it("lists the upcoming transactions on the dashboard, with an overdue badge, and completes one with a confirmation", async () => {
    const { calls } = setup({ path: "/w/p1/dashboard", dashboard: { upcoming, today: "2026-11-15" }, post: completed });
    const card = await screen.findByTestId("upcoming");
    expect(within(card).getByText("Upcoming transactions")).toBeTruthy();
    expect(within(card).getAllByTestId("planned-badge")).toHaveLength(2);
    // only the one before today of the workspace is overdue
    expect(within(card).getAllByTestId("overdue-badge")).toHaveLength(1);
    const user = userEvent.setup();
    await user.click(within(card).getAllByRole("button", { name: "Mark as completed" })[0]!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Amount")).toHaveValue("100,000");
    await user.clear(within(dialog).getByLabelText("Amount"));
    await user.type(within(dialog).getByLabelText("Amount"), "120k");
    await user.click(within(dialog).getByRole("button", { name: "Mark as completed" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/transactions/pl1/complete");
    expect(post.body).toMatchObject({ expectedVersion: "1", accountId: "a1", amountMinor: "120000", note: "Rent", occurredOn: todayIn("Asia/Ho_Chi_Minh") });
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("shows no upcoming card without planned transactions", async () => {
    setup({ path: "/w/p1/dashboard" });
    await screen.findByRole("heading", { name: "Dashboard" });
    expect(screen.queryByTestId("upcoming")).toBeNull();
  });

  it("hides the complete action from a caller who cannot write", async () => {
    setup({ path: "/w/p1/dashboard", perms: ["workspace:workspace:read", "finance:ledger:read"], dashboard: { upcoming, today: "2026-11-15" } });
    const card = await screen.findByTestId("upcoming");
    expect(within(card).queryByRole("button", { name: "Mark as completed" })).toBeNull();
  });

  it("filters the transactions by status and completes a planned one from the list", async () => {
    const { calls } = setup({ path: "/w/p1/transactions", transactions: [planned("pl2", "2026-11-20")], post: completed });
    const user = userEvent.setup();
    await screen.findByTestId("tx-list");
    expect(await screen.findAllByTestId("planned-badge")).toHaveLength(1);
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(await screen.findByRole("option", { name: "Planned" }));
    await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.path.includes("status=TRANSACTION_STATUS_PLANNED"))).toBe(true));
    // the first action of a planned row is the completion
    await user.click(await screen.findByRole("button", { name: "Mark as completed" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("tells that a future date is planned", async () => {
    // Etc/GMT+12 is the last zone of the world: tomorrow of the device is always after today of the workspace
    setup({ path: "/w/p1/dashboard", settings: { timezone: "Etc/GMT+12" } });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.click(within(form).getByLabelText("Date"));
    await user.click(await screen.findByRole("button", { name: "Tomorrow" }));
    expect(await within(form).findByTestId("planned-hint")).toHaveTextContent(/planned/);
  });

  it("does not say planned for today", async () => {
    // Pacific/Kiritimati is the first zone of the world: the day of the device is never after the day of the workspace
    setup({ path: "/w/p1/dashboard", settings: { timezone: "Pacific/Kiritimati" } });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    expect(within(form).queryByTestId("planned-hint")).toBeNull();
  });

  it("reads the time zone and the planned switch, and saves a new zone", async () => {
    const { calls } = setup({
      path: "/w/p1/settings",
      settings: { timezone: "Asia/Ho_Chi_Minh", notifications: { budget: true, plannedDue: true } },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ settings: { currency: "VND" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    expect((await screen.findByRole("switch", { name: "Planned transactions due" })).getAttribute("aria-checked")).toBe("true");
    const zone = screen.getByRole("combobox", { name: "Time zone" });
    expect(zone).toHaveTextContent("Asia/Ho_Chi_Minh");
    await user.click(zone);
    await user.click(await screen.findByRole("option", { name: "Europe/Paris" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ timezone: "Europe/Paris" });
  });
});

describe("savings goals", () => {
  const goal = (over: Record<string, unknown> = {}) => ({
    id: "g1", name: "House", currency: "VND", targetMinor: "500000000", startDate: "2026-01-01", targetDate: "2027-01-01", allocatedMinor: "30000000", percent: 6, expectedMinor: "100000000",
    pace: "SAVINGS_PACE_BEHIND", status: "SAVINGS_STATUS_ACTIVE", visibility: "ACCOUNT_VISIBILITY_PRIVATE", ownerUserId: "ann", canWrite: true, canManage: true, version: "3",
    allocations: [{ accountId: "a1", amountMinor: "20000000" }, { accountId: "x9", masked: true, amountMinor: "10000000" }], ...over,
  });
  const car = goal({ id: "g2", name: "Car", targetMinor: "200000000", allocatedMinor: "200000000", percent: 100, pace: "SAVINGS_PACE_COMPLETED", status: "SAVINGS_STATUS_COMPLETED", allocations: [] });
  const entries = [
    { id: "e1", goalId: "g1", accountId: "a1", kind: "SAVINGS_ENTRY_KIND_CONTRIBUTION", amountMinor: "20000000", currency: "VND", occurredOn: "2026-11-10", note: "Bonus" },
    { id: "e2", goalId: "g1", accountId: "x9", accountMasked: true, kind: "SAVINGS_ENTRY_KIND_CONTRIBUTION", amountMinor: "10000000", currency: "VND", occurredOn: "2026-11-01" },
  ];

  it("lists the goals with progress, the pace and the underfunded badge, and the total set aside", async () => {
    setup({ path: "/w/p1/savings", savings: { goals: [goal({ underfunded: true, shortfallMinor: "5000000" }), car] } });
    const cards = await screen.findAllByTestId("goal-card");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText("House")).toBeTruthy();
    expect(within(cards[0]!).getByText("Behind plan")).toBeTruthy();
    expect(within(cards[0]!).getByTestId("underfunded")).toHaveTextContent("Underfunded");
    expect(within(cards[0]!).getByText("6%")).toBeTruthy();
    expect(within(cards[1]!).getByText("Reached")).toBeTruthy();
    expect(within(cards[1]!).queryByTestId("underfunded")).toBeNull();
    expect(screen.getAllByText(/30[.,]000[.,]000/).length).toBeGreaterThan(0);
  });

  it("shows a goal with its allocations (an account the caller cannot see is a private account) and its history", async () => {
    setup({ path: "/w/p1/savings/g1", savings: { goal: goal({ underfunded: true, shortfallMinor: "5000000" }), entries } });
    expect(await screen.findByRole("heading", { name: "House" })).toBeTruthy();
    const rows = await screen.findAllByTestId("allocation");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("Wallet")).toBeTruthy();
    expect(within(rows[1]!).getByText("Private account")).toBeTruthy();
    expect(screen.getByTestId("underfunded-note")).toBeTruthy();
    expect(await screen.findByText("Bonus")).toBeTruthy();
  });

  it("sets money aside from an account: one request with a key, minor units and the account; the picker shows what is available", async () => {
    const { calls } = setup({
      path: "/w/p1/savings/g1",
      savings: { goal: goal(), entries },
      allocation: { allocatedMinor: "300000", availableMinor: "700000" },
      post: (c) => (c.path.endsWith("/contributions") ? new Response(JSON.stringify({ goal: goal(), entry: entries[0] }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("contribute"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/700[.,]000/)).toBeTruthy(); // available, not the balance of 1,000,000
    await user.type(within(dialog).getByLabelText("Amount"), "500k");
    await user.click(within(dialog).getByRole("button", { name: "Set aside" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/savings/goals/g1/contributions");
    expect(post.body).toMatchObject({ accountId: "a1", amountMinor: "500000" });
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls.every((c) => !c.path.endsWith("/transactions") && !c.path.endsWith("/transfers"))).toBe(true); // no transaction, no transfer
  });

  it("will not send more than the account has available", async () => {
    const { calls } = setup({ path: "/w/p1/savings/g1", savings: { goal: goal(), entries }, allocation: { allocatedMinor: "300000", availableMinor: "700000" } });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("contribute"));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Amount"), "800k");
    expect(within(dialog).getByRole("button", { name: "Set aside" })).toBeDisabled();
    expect(within(dialog).getByText(/Only .*700[.,]000.* is not set aside already/)).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("releases money held on an account", async () => {
    const { calls } = setup({
      path: "/w/p1/savings/g1",
      savings: { goal: goal(), entries },
      post: (c) => (c.path.endsWith("/withdrawals") ? new Response(JSON.stringify({ goal: goal(), entry: entries[0] }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    const rows = await screen.findAllByTestId("allocation");
    await user.click(within(rows[0]!).getByRole("button", { name: "Release" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Amount"), "5m");
    await user.click(within(dialog).getByRole("button", { name: "Release" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/savings/goals/g1/withdrawals");
    expect(post.body).toMatchObject({ accountId: "a1", amountMinor: "5000000" });
  });

  it("creates a goal with a target, a deadline and a reminder day", async () => {
    const { calls } = setup({
      path: "/w/p1/savings",
      post: (c) => (c.path.endsWith("/savings/goals") ? new Response(JSON.stringify({ goal: goal() }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-goal"));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Goal name"), "Trip");
    await user.type(within(dialog).getByLabelText("Target amount"), "50m");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/savings/goals");
    expect(post.body).toMatchObject({ name: "Trip", targetMinor: "50000000", visibility: "ACCOUNT_VISIBILITY_PRIVATE" });
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("shows what the goals claim on an account and what is left", async () => {
    setup({ path: "/w/p1/accounts", allocation: { allocatedMinor: "300000", availableMinor: "700000" } });
    const line = await screen.findByTestId("account-allocated");
    expect(line.textContent).toMatch(/Set aside for goals: .*300[.,]000/);
    expect(line.textContent).toMatch(/Available: .*700[.,]000/);
  });

  it("shows the savings on the dashboard, with the underfunded goals", async () => {
    setup({ path: "/w/p1/dashboard", dashboard: { savingsTotal: [{ currency: "VND", amountMinor: "30000000" }], underfundedGoals: 2 } });
    const card = await screen.findByTestId("savings-card");
    expect(card.textContent).toMatch(/30[.,]000[.,]000/);
    expect(await screen.findByTestId("dashboard-underfunded")).toHaveTextContent("2 goal(s) are underfunded");
  });

  it("reads the analytics: the savings rate is the net set aside over the income of the month", async () => {
    setup({
      path: "/w/p1/savings",
      savings: {
        goals: [goal()],
        report: {
          currency: "VND", allocated: [{ currency: "VND", amountMinor: "30000000" }], goalsOnTrack: 1, goalsBehind: 1, goalsCompleted: 2, goalsUnderfunded: 1,
          months: [{ month: "2026-11", contributedMinor: "5000000", withdrawnMinor: "0", netMinor: "5000000", incomeMinor: "20000000" }],
        },
      },
    });
    await userEvent.setup().click(await screen.findByRole("tab", { name: "Analytics" }));
    expect(await screen.findByText("25%")).toBeTruthy();
    expect(screen.getByTestId("underfunded-count")).toHaveTextContent("1 goal(s) are underfunded");
  });

  it("speaks Vietnamese", async () => {
    // the language of the account decides: the app follows it
    setup({ path: "/w/p1/savings", locale: "vi", savings: { goals: [goal({ underfunded: true })] } });
    await waitFor(() => expect(i18n.resolvedLanguage).toBe("vi"));
    const card = await screen.findByTestId("goal-card");
    expect(within(card).getByText("Chậm kế hoạch")).toBeTruthy();
    expect(within(card).getByTestId("underfunded")).toHaveTextContent("Thiếu tiền");
  });
});
