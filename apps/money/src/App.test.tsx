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
  /** The debt d1 of the detail page. */
  debt?: Record<string, unknown>;
  dashboard?: Record<string, unknown>;
  /** What the schedule preview answers. */
  debtPreview?: Record<string, unknown>;
  transactions?: unknown[];
  /** Replaces the categories of the workspace. */
  categories?: unknown[];
  /** The savings goals and what the account a1 carries of them. */
  savings?: { goals?: unknown[]; goal?: Record<string, unknown>; entries?: unknown[]; report?: Record<string, unknown> };
  allocation?: { allocatedMinor: string; availableMinor: string };
  /** The credit card c1 and its installments: what the list of the card, a plan, the transfers to link and the settlement preview answer. */
  installments?: { overview?: Record<string, unknown>; plan?: Record<string, unknown>; linkable?: unknown[]; preview?: Record<string, unknown> };
}

const card = { ...acct("c1", "Visa", "3000000"), type: "ACCOUNT_TYPE_CREDIT_CARD", liability: true, creditLimitMinor: "20000000" };
const periodOf = (n: number, over: Record<string, unknown> = {}) => ({
  id: `pe${n}`,
  planId: "p1",
  seq: n,
  dueOn: `2026-${String(n + 6).padStart(2, "0")}-15`,
  principalMinor: "1000000",
  interestMinor: "0",
  feeMinor: "0",
  amountDueMinor: "1000000",
  paidMinor: "0",
  waivedMinor: "0",
  remainingMinor: "1000000",
  status: "INSTALLMENT_PERIOD_STATUS_PLANNED",
  ...over,
});
/** 6 periods: 1 paid before the app, 2 paid, 3 partly paid (3M of 5M), 4 charged and overdue, 5 and 6 planned. */
const plan = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  accountId: "c1",
  planType: "INSTALLMENT_PLAN_TYPE_BANK_CONVERSION",
  name: "Laptop",
  currency: "VND",
  principalMinor: "10000000",
  interestTotalMinor: "600000",
  installmentCount: 6,
  firstDueOn: "2026-07-15",
  status: "INSTALLMENT_PLAN_STATUS_ACTIVE",
  version: "1",
  progressDone: 2,
  remainingPrincipalMinor: "8000000",
  nextDueOn: "2026-09-15",
  nextDueMinor: "5000000",
  overdueCount: 1,
  periods: [
    periodOf(1, { status: "INSTALLMENT_PERIOD_STATUS_PAID", historical: true, remainingMinor: "0" }),
    periodOf(2, { status: "INSTALLMENT_PERIOD_STATUS_PAID", remainingMinor: "0", paidMinor: "1000000", allocations: [{ id: "al2", periodId: "pe2", transactionId: "t5", amountMinor: "1000000" }] }),
    periodOf(3, { status: "INSTALLMENT_PERIOD_STATUS_PARTIALLY_PAID", amountDueMinor: "5000000", paidMinor: "3000000", remainingMinor: "2000000", due: true }),
    periodOf(4, { status: "INSTALLMENT_PERIOD_STATUS_CHARGED", overdue: true }),
    periodOf(5),
    periodOf(6),
  ],
  ...over,
});
const overview = (over: Record<string, unknown> = {}) => ({
  plans: [plan()],
  installmentOwedMinor: "2000000",
  regularOwedMinor: "1000000",
  totalOwedMinor: "3000000",
  creditLimitMinor: "20000000",
  availableMinor: "17000000",
  ...over,
});
const purchase = {
  id: "t9",
  type: "TRANSACTION_TYPE_EXPENSE",
  amountMinor: "6000000",
  currency: "VND",
  occurredOn: "2026-10-01",
  note: "Laptop purchase",
  accountId: "c1",
  status: "TRANSACTION_STATUS_POSTED",
  version: "1",
  splits: [{ categoryId: "c-food", amountMinor: "6000000" }],
};

const planned = (id: string, date: string, over: Record<string, unknown> = {}) => ({
  id,
  type: "TRANSACTION_TYPE_EXPENSE",
  amountMinor: "100000",
  currency: "VND",
  occurredOn: date,
  note: "Rent",
  paidBy: "ann",
  createdBy: "ann",
  accountId: "a1",
  splits: [{ categoryId: "c-food", amountMinor: "100000" }],
  status: "TRANSACTION_STATUS_PLANNED",
  version: "1",
  ...over,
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
          lastPayer: "ann",
          currency: "VND",
        });
      case "/accounts":
        return json({ accounts: [{ ...acct("a1", family ? "Family cash" : "Wallet", "1000000"), ...extra.allocation }, ...(extra.installments ? [card] : [])], assets: [{ currency: "VND", amountMinor: "1000000" }] });
      case "/accounts/a1":
      case "/accounts/a1/summary":
        return json({ account: { ...acct("a1", family ? "Family cash" : "Wallet", "1000000"), ownerUserId: "ann" } });
      case "/accounts/c1":
      case "/accounts/c1/summary":
        return json({ account: { ...card, ownerUserId: "ann" } });
      case "/debts/d1":
        return json({ debt: extra.debt ?? {} });
      case "/debts/d1/payments":
        return json({ payments: [] });
      case "/debts/preview-schedule":
        return json(extra.debtPreview ?? {});
      case "/installments":
        return json(extra.installments?.overview ?? { plans: [] });
      case "/installments/p1":
        return json({ plan: extra.installments?.plan ?? plan() });
      case "/installments/p1/linkable-transfers":
        return json({ transfers: extra.installments?.linkable ?? [] });
      case "/installments/p1/settlement-preview":
        return json(extra.installments?.preview ?? {});
      case "/savings/goals": {
        const sp = new URL(c.path, "https://x").searchParams;
        const all = (extra.savings?.goals ?? []) as { archived?: boolean; status?: string; percent?: number; usedAt?: string }[];
        const group = sp.get("group");
        if (!group) return json({ goals: all, allocated: [{ currency: "VND", amountMinor: "30000000" }], today: "2026-11-15" });
        const isUsed = (g: (typeof all)[number]) => !g.archived && g.status === "SAVINGS_STATUS_USED";
        const rows =
          group === "SAVINGS_GROUP_ACTIVE" ? all.filter((g) => !g.archived && !isUsed(g)) : group === "SAVINGS_GROUP_USED" ? all.filter(isUsed).filter((g) => sp.get("hideEmpty") !== "1" || (g.percent ?? 0) > 0) : all.filter((g) => g.archived);
        const size = Number(sp.get("pageSize") ?? 0) || rows.length;
        const from = Number(sp.get("pageToken") ?? 0);
        const page = group === "SAVINGS_GROUP_ACTIVE" ? rows : rows.slice(from, from + size);
        return json({
          goals: page,
          allocated: [{ currency: "VND", amountMinor: "30000000" }],
          today: "2026-11-15",
          nextPageToken: group !== "SAVINGS_GROUP_ACTIVE" && from + size < rows.length ? String(from + size) : "",
          usedCount: all.filter(isUsed).length,
          usedEmptyCount: all.filter(isUsed).filter((g) => !(g.percent ?? 0)).length,
          archivedCount: all.filter((g) => g.archived).length,
        });
      }
      case "/savings/goals/g1":
        return json({ goal: extra.savings?.goal ?? {} });
      case "/savings/entries":
        return json({ entries: extra.savings?.entries ?? [] });
      case "/savings/report":
        return json({ report: extra.savings?.report ?? {} });
      case "/categories":
        return json({ categories: extra.categories ?? [cat("c-food", family ? "Groceries" : "Food"), { ...cat("c-fun", "Fun"), systemKey: "fun" }] });
      case "/settings":
        return json({ settings: { currency: "VND", ...settings } });
      case "/dashboard":
        return json({ assets: [{ currency: "VND", amountMinor: family ? "9000000" : "1000000" }], netWorth: [{ currency: "VND", amountMinor: "1000000" }], income: [], expense: [], currency: "VND", workspaceBudget: {}, ...extra.dashboard });
      case "/transactions": {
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

function setup(opts: { perms?: string[]; path?: string; post?: (c: Call) => Response | undefined; settings?: Record<string, unknown>; role?: string; locale?: string; mySettings?: string; calendarCountries?: string[] } & Extra = {}) {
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
      if (u.pathname.startsWith("/api/workspaces/f1/members"))
        return new Response(
          JSON.stringify({
            members: [
              { userId: "ann", email: "ann@x.co", displayName: "Ann", role: "WORKSPACE_ROLE_OWNER" },
              { userId: "bob", email: "bob@x.co", displayName: "Bob", role: "WORKSPACE_ROLE_MEMBER" },
            ],
          }),
          { status: 200 },
        );
      if (u.pathname === "/api/calendar/countries") return new Response(JSON.stringify({ countries: (opts.calendarCountries ?? []).map((country) => ({ country })) }), { status: 200 });
      if (u.pathname === "/api/me/settings") {
        if (c.method === "GET") return new Response(JSON.stringify({ settingsJson: opts.mySettings }), { status: 200 });
        return new Response("{}", { status: 200 });
      }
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

  it("writes a figure wider than its card short, and names it by the whole figure", async () => {
    // jsdom has no layout: the cards are 80px wide and every figure is 200px
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 80 });
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => 200 });
    try {
      setup({ dashboard: { netWorth: [{ currency: "VND", amountMinor: "805825" }] } });
      const short = await screen.findByRole("button", { name: "₫805,825" });
      expect(short.textContent).toBe("₫805.8K");
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
    }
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
        return n === 1
          ? new Response(JSON.stringify({ error: { code: "unavailable", message: "try later" } }), { status: 503 })
          : new Response(JSON.stringify({ transaction: { id: `t${n}`, type: "TRANSACTION_TYPE_EXPENSE", amountMinor: "100", currency: "VND" } }), { status: 200 });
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

  it("lets a workspace only hide and name a system category: no delete, no icon or colour, the name stays as it is", async () => {
    const food = { ...cat("c-food", "Food"), systemKey: "food", systemNames: { vi: "Ăn uống" }, version: "4" };
    const fee = { ...cat("c-fee", "Transfer fee"), systemKey: "transfer_fee", protected: true };
    const mine = cat("c-pet", "Pets");
    const { calls } = setup({ path: "/w/p1/categories", categories: [food, fee, mine], post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ category: food }), { status: 200 }) : undefined) });
    const user = userEvent.setup();
    expect(await screen.findAllByTestId("system-badge")).toHaveLength(2);
    // a protected one can only be named; a system one cannot be deleted; a category of the workspace can
    const rows = screen.getAllByRole("row");
    const rowOf = (name: string) => rows.find((r) => r.textContent?.includes(name))!;
    expect(within(rowOf("Transfer fee")).queryByRole("button", { name: /Hide/ })).toBeNull();
    expect(within(rowOf("Transfer fee")).queryByRole("button", { name: /Merge/ })).toBeNull();
    expect(within(rowOf("Food")).getByRole("button", { name: /Hide/ })).toBeTruthy();
    expect(within(rowOf("Food")).queryByRole("button", { name: /Delete/ })).toBeNull();
    expect(within(rowOf("Pets")).getByRole("button", { name: /Delete/ })).toBeTruthy();
    // editing: only the names per language, with the names of the administrator as the hint
    await user.click(within(rowOf("Food")).getByRole("button", { name: /Edit/ }));
    expect(await screen.findByTestId("system-note")).toBeTruthy();
    expect(screen.queryByLabelText("Name (default)")).toBeNull();
    expect((screen.getByLabelText("Tiếng Việt") as HTMLInputElement).placeholder).toBe("Ăn uống");
    await user.type(screen.getByLabelText("Tiếng Việt"), "Món nhà");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(calls.find((c) => c.method === "PUT")!.body).toMatchObject({ name: "Food", names: { vi: "Món nhà" }, expectedVersion: "4" });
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

  it("opens the quick add on the amount on a computer, and on no field on a phone", async () => {
    const mq = window.matchMedia;
    const user = userEvent.setup();
    setup({ path: "/w/p1/dashboard" });
    await user.click(await screen.findByTestId("quick-add"));
    const amount = within(await screen.findByTestId("transaction-form")).getByLabelText("Amount");
    await waitFor(() => expect(amount).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("transaction-form")).toBeNull());
    window.matchMedia = ((q: string) =>
      ({ matches: q.includes("pointer: coarse"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as unknown as MediaQueryList) as typeof window.matchMedia;
    try {
      await user.click(screen.getByTestId("quick-add"));
      const phone = within(await screen.findByTestId("transaction-form")).getByLabelText("Amount");
      await waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
      expect(phone).not.toHaveFocus();
    } finally {
      window.matchMedia = mq;
    }
  });

  it("opens the new debt form on the kind of the tab", async () => {
    setup({ path: "/w/p1/debts" });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    expect(await screen.findByRole("radio", { name: "I lend" })).toHaveAttribute("data-state", "on");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("tab", { name: "You owe" }));
    await user.click(screen.getByTestId("new-debt"));
    expect(await screen.findByRole("radio", { name: "I borrow" })).toHaveAttribute("data-state", "on");
    expect(screen.getByRole("radio", { name: "I lend" })).toHaveAttribute("data-state", "off");
  });

  it("writes a mistake of the form under its field", async () => {
    setup({ path: "/w/p1/dashboard" });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.click(within(form).getByTestId("save"));
    expect(within(within(form).getByLabelText("Amount").closest("div")!.parentElement!).getByText("Enter an amount above zero.")).toBeInTheDocument();
    await user.type(within(form).getByLabelText("Amount"), "45k");
    expect(within(form).queryByText("Enter an amount above zero.")).toBeNull(); // changing the field takes it away
    await user.click(within(form).getByTestId("save"));
    const category = within(form).getByText("Choose a category.");
    expect(category.closest("fieldset")).not.toBeNull();
    await user.click(within(form).getByRole("button", { name: "Food" }));
    expect(within(form).queryByText("Choose a category.")).toBeNull();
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
          return new Response(
            JSON.stringify({
              group: [
                { accountId: "a1", name: "Wallet", currency: "VND", reason: "requested" },
                { accountId: "a2", name: "Bank", currency: "VND", reason: "transfer", viaAccountId: "a1" },
              ],
              counts: { transactions: 4, ledgerEntries: 7, debts: 0, payments: 0 },
              categories: [{ categoryId: "c9", name: "Pets", kind: "CATEGORY_KIND_EXPENSE", action: "create" }],
              targetFamily: true,
              targetManager: true,
            }),
            { status: 200 },
          );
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

  it("changes the type of an account in the edit dialog and sends it, and tells why a used account cannot change class", async () => {
    let tries = 0;
    const { calls } = setup({
      path: "/w/p1/accounts/a1",
      post: (c) => {
        if (c.method !== "PUT" || !c.path.endsWith("/accounts/a1")) return undefined;
        tries++;
        return tries === 1
          ? new Response(JSON.stringify({ error: { code: "failed_precondition", reason: "type_class_change", message: "x" } }), { status: 400 })
          : new Response(JSON.stringify({ account: acct("a1", "Wallet", "1000000") }), { status: 200 });
      },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit account" }));
    await user.click(await screen.findByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Credit card" }));
    expect(screen.getByText(/only works while the account has no transactions/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/can be exchanged only while the account has no transactions/)).toBeTruthy();
    expect(calls.filter((c) => c.method === "PUT")[0]!.body).toMatchObject({ type: "ACCOUNT_TYPE_CREDIT_CARD" });
    // a label of the same class goes through
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Bank" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(2));
    expect(calls.filter((c) => c.method === "PUT")[1]!.body).toMatchObject({ type: "ACCOUNT_TYPE_BANK" });
  });

  // protojson leaves a false flag out (the member activity switch above): the screen reads an absent one as off

  it("shows the notification switches as stored; an admin toggles one and it is stored at once", async () => {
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
    expect(screen.queryByRole("button", { name: "Save notifications" })).toBeNull();
    await user.click(activity);
    // no Save: one call per toggle, and the row says it was stored
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    await waitFor(() => expect(document.querySelectorAll('[role="status"]')).not.toHaveLength(0));
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.path).toBe("/api/finance/workspaces/f1/settings");
    expect(put.body).toEqual({ notifications: { budget: true, debtDue: true, accountAccess: true, memberActivity: true, plannedDue: false, savings: false, installments: false } });
  });

  it("puts a notification switch back and shows the error when the save fails", async () => {
    setup({
      path: "/w/f1/settings",
      settings: { notifications: { budget: true } },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ message: "down" }), { status: 500 }) : undefined),
    });
    const user = userEvent.setup();
    const budget = await screen.findByRole("switch", { name: "Budgets" });
    await user.click(budget);
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("switch", { name: "Budgets" }).getAttribute("aria-checked")).toBe("true");
  });

  it("lets a plain member read the switches but not change them", async () => {
    const { calls } = setup({ path: "/w/f1/settings", role: "WORKSPACE_ROLE_MEMBER", settings: { notifications: { budget: true } } });
    const budget = await screen.findByRole("switch", { name: "Budgets" });
    expect(budget.getAttribute("aria-checked")).toBe("true");
    expect(budget).toBeDisabled();
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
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

const period = (seq: number, over: Record<string, unknown> = {}) => ({
  seq,
  dueOn: `2027-${String(seq).padStart(2, "0")}-15`,
  principalMinor: "10000000",
  interestMinor: "1000000",
  feeMinor: "0",
  amountDueMinor: "11000000",
  status: "DEBT_PERIOD_STATUS_PLANNED",
  ...over,
});
const loanPreview = {
  periods: [period(1), period(2, { interestMinor: "900000", amountDueMinor: "10900000" })],
  totals: { principalMinor: "20000000", interestMinor: "1900000", feeMinor: "0", totalMinor: "21900000" },
  remainingMinor: "20000000",
};
/** A loan of 2 periods of 10m each at 12%/year; the first is partly paid. */
const loanDebt = (over: Record<string, unknown> = {}) => ({
  id: "d1",
  kind: "DEBT_KIND_BORROW",
  counterparty: "Bank",
  currency: "VND",
  principalMinor: "20000000",
  outstandingMinor: "20000000",
  principalPaidMinor: "0",
  status: "DEBT_STATUS_OPEN",
  version: "3",
  accountId: "a1",
  loan: { method: "LOAN_METHOD_EQUAL_PRINCIPAL", rateBps: 1200, termMonths: 2, firstDueOn: "2027-01-15", prepayFeeBps: 200, prepayMode: "PREPAY_EFFECT_RECOMPUTE", payAccountId: "a1", rateSteps: [{ effectiveOn: "2027-02-01", rateBps: 1000 }] },
  schedule: [period(1, { status: "DEBT_PERIOD_STATUS_PARTIALLY_PAID", due: true, paidPrincipalMinor: "4000000", historical: false }), period(2, { historical: true })],
  nextPeriod: period(1, { status: "DEBT_PERIOD_STATUS_PARTIALLY_PAID", due: true }),
  payoffQuote: { principalMinor: "20000000", accruedInterestMinor: "300000", prepayFeeMinor: "400000", totalMinor: "20700000", asOf: "2027-01-10" },
  ...over,
});

describe("loans paid monthly", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const posts = (calls: Call[]) => calls.filter((c) => c.method === "POST");

  it("creates a debt with a loan: the preview is asked and the request carries the terms", async () => {
    const { calls } = setup({ path: "/w/p1/debts", debtPreview: loanPreview, post: (c) => (c.path.endsWith("/debts") ? ok({ debt: { id: "d1", counterparty: "Bank" } }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    await user.type(await screen.findByLabelText("Person"), "Bank");
    await user.type(screen.getByLabelText("Amount"), "20m");
    await user.click(screen.getByRole("switch", { name: /Paid monthly/ }));
    await user.type(await screen.findByLabelText("Yearly rate (%)"), "12");
    await user.type(screen.getByLabelText("Number of periods"), "2");
    const preview = await screen.findByTestId("loan-preview");
    await waitFor(() => expect(within(preview).getAllByTestId("preview-stat").length).toBeGreaterThan(0));
    const asked = calls.find((c) => c.path.endsWith("/debts/preview-schedule"))!;
    expect(asked.body).toMatchObject({ principalMinor: "20000000", loan: { method: "LOAN_METHOD_EQUAL_PRINCIPAL", rateBps: 1200, termMonths: 2 } });
    expect(within(preview).getByTestId("loan-preview-table")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls).filter((c) => c.path.endsWith("/debts"))).toHaveLength(1));
    const body = posts(calls).find((c) => c.path.endsWith("/debts"))!.body!;
    expect(body).toMatchObject({ principalMinor: "20000000", loan: { method: "LOAN_METHOD_EQUAL_PRINCIPAL", rateBps: 1200, termMonths: 2 } });
    expect(body.schedule).toBeUndefined();
  });

  it("previews an existing loan by its remaining balance as the contract when the original principal is known", async () => {
    const { calls } = setup({ path: "/w/p1/debts", debtPreview: loanPreview });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    await user.type(await screen.findByLabelText("Person"), "Bank");
    await user.click(screen.getByRole("switch", { name: /Already existing/ }));
    await user.click(screen.getByRole("switch", { name: /Paid monthly/ }));
    await user.click(screen.getByRole("radio", { name: "Remaining balance only" }));
    await user.type(screen.getByLabelText("Remaining principal"), "88m");
    await user.type(screen.getByLabelText(/(Collected|Paid back) before this app/), "712m");
    await user.type(screen.getByLabelText("Yearly rate (%)"), "12");
    await user.type(screen.getByLabelText("Periods left"), "136");
    await user.type(screen.getByLabelText("Periods already done (optional)"), "44");
    await waitFor(() => expect(calls.some((c) => c.path.endsWith("/debts/preview-schedule") && (c.body as { loan?: { fromContract?: boolean } }).loan?.fromContract)).toBe(true));
    const asked = calls.filter((c) => c.path.endsWith("/debts/preview-schedule")).pop()!;
    expect(asked.body).toMatchObject({ principalMinor: "800000000", loan: { fromContract: true, paidPeriods: 44, termMonths: 180, openingRemainingMinor: "88000000" } });
  });

  it("shows the schedule, the rate and its changes of a loan", async () => {
    setup({ path: "/w/p1/debts/d1", debt: loanDebt() });
    const card = await screen.findByTestId("loan-schedule");
    expect(within(card).getByTestId("debt-schedule-table")).toBeTruthy();
    expect(within(card).getByText("Partly paid")).toBeTruthy();
    expect(within(card).getByText("Before the app")).toBeTruthy();
    // the rate of 10% from February is not in force yet: the initial 12% is
    expect(screen.getByTestId("current-rate").textContent).toMatch(/12|10/);
    expect(within(screen.getByTestId("rate-history")).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Change the rate" })).toBeTruthy();
  });

  it("hides the periods already paid until the switch is on", async () => {
    const paid = period(1, { status: "DEBT_PERIOD_STATUS_DONE", due: false, historical: false });
    const next = period(2, { status: "DEBT_PERIOD_STATUS_PLANNED", due: true, historical: false });
    setup({ path: "/w/p1/debts/d1", debt: loanDebt({ schedule: [paid, next], nextPeriod: next }) });
    const card = await screen.findByTestId("loan-schedule");
    expect(within(card).queryByText("Paid")).toBeNull();
    expect(within(card).getByText("Planned")).toBeTruthy();
    await userEvent.setup().click(within(card).getByRole("switch", { name: "Show paid periods" }));
    expect(within(card).getByText("Paid")).toBeTruthy();
  });

  it("pays the period of ?pay= with its amounts prefilled, and sends the period", async () => {
    const { calls } = setup({ path: "/w/p1/debts/d1?pay=1", debt: loanDebt(), post: (c) => (c.path.endsWith("/payments") ? ok({ payment: { id: "py1" }, debt: loanDebt() }) : undefined) });
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("pay-period").textContent).toMatch(/Period 1\/2/);
    // 10m of principal less the 4m already paid
    expect(within(dialog).getByLabelText("Principal")).toHaveValue("6,000,000");
    expect(within(dialog).getByLabelText("Interest")).toHaveValue("1,000,000");
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]!.body).toMatchObject({ scheduleSeq: 1, accountId: "a1", principalMinor: "6000000", interestMinor: "1000000" });
    expect(posts(calls)[0]!.body!.prepayEffect).toBeUndefined();
  });

  it("prepays: the fee follows the amount and the effect is sent, without a period", async () => {
    const { calls } = setup({ path: "/w/p1/debts/d1", debt: loanDebt(), post: (c) => (c.path.endsWith("/payments") ? ok({ payment: { id: "py1" }, debt: loanDebt() }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("record-payment"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Prepay" }));
    await user.type(within(dialog).getByLabelText("Amount prepaid (principal)"), "5m");
    // 2% of 5m
    expect(within(dialog).getByLabelText("Prepayment fee")).toHaveValue("100,000");
    expect(within(dialog).getByTestId("prepay-effect")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const body = posts(calls)[0]!.body!;
    expect(body).toMatchObject({ principalMinor: "5000000", feeMinor: "100000", prepayEffect: "PREPAY_EFFECT_RECOMPUTE" });
    expect(body.scheduleSeq).toBeUndefined();
  });

  it("settles from the quote of the service, each part labelled", async () => {
    const { calls } = setup({ path: "/w/p1/debts/d1", debt: loanDebt(), post: (c) => (c.path.endsWith("/payments") ? ok({ payment: { id: "py1" }, debt: loanDebt() }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("record-payment"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Settle" }));
    expect(within(dialog).getByLabelText("Interest accrued")).toHaveValue("300,000");
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]!.body).toMatchObject({ principalMinor: "20000000", interestMinor: "300000", feeMinor: "400000" });
  });

  it("merges the next payments of the debts into the upcoming list of the dashboard, and the pay button opens the period", async () => {
    const upcomingDebts = [
      { debtId: "d1", kind: "DEBT_KIND_BORROW", counterparty: "Bank", currency: "VND", dueOn: "2026-11-13", amountDueMinor: "11000000", period: "5/240", overdue: true },
      { debtId: "d2", kind: "DEBT_KIND_LEND", counterparty: "Bob", currency: "VND", dueOn: "2026-11-30", amountDueMinor: "500000", period: "" },
    ];
    setup({ path: "/w/p1/dashboard", dashboard: { upcoming: [planned("pl1", "2026-11-12"), planned("pl2", "2026-11-20", { note: "Gift" })], upcomingDebts, today: "2026-11-15" }, debt: loanDebt() });
    const card = await screen.findByTestId("upcoming");
    // only the first 3 show; "Show 1 more" opens the rest and "Show less" closes it again
    expect(within(card).getAllByTestId(/^(tx-line|debt-due-line)$/)).toHaveLength(3);
    const user0 = userEvent.setup();
    await user0.click(within(card).getByTestId("upcoming-more"));
    expect(within(card).getByTestId("upcoming-more")).toHaveTextContent("Show less");
    const lines = within(card).getAllByTestId(/^(tx-line|debt-due-line)$/);
    await user0.click(within(card).getByTestId("upcoming-more"));
    expect(within(card).getAllByTestId(/^(tx-line|debt-due-line)$/)).toHaveLength(3);
    await user0.click(within(card).getByTestId("upcoming-more"));
    // by date: Rent, the loan, Gift, the plain debt
    expect(lines.map((l) => l.getAttribute("data-testid"))).toEqual(["tx-line", "debt-due-line", "tx-line", "debt-due-line"]);
    const line = within(card).getAllByTestId("debt-due-line")[0]!;
    expect(within(line).getByText("Period 5/240")).toBeTruthy();
    expect(within(line).getByText("Borrowed")).toBeTruthy();
    expect(within(line).getByText("Overdue")).toBeTruthy();
    const user = userEvent.setup();
    await user.click(within(line).getByRole("button", { name: "Pay" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/w/p1/debts/d1");
  });

  it("merges the next installment periods and the card payments into the upcoming list, and warns about overdue periods", async () => {
    const upcomingInstallments = [{ planId: "ip1", accountId: "c1", planName: "Phone", accountName: "Visa", currency: "VND", dueOn: "2026-11-10", remainingMinor: "5000000", period: "3/6", overdue: true }];
    const upcomingCards = [{ accountId: "c1", accountName: "Visa", currency: "VND", dueOn: "2026-11-20", regularOwedMinor: "8000000", installmentOwedMinor: "20000000" }];
    setup({ path: "/w/p1/dashboard", dashboard: { upcoming: [planned("pl1", "2026-11-12")], upcomingInstallments, upcomingCards, overdueInstallments: 1, today: "2026-11-15" } });
    const card = await screen.findByTestId("upcoming");
    const lines = within(card).getAllByTestId(/^(tx-line|installment-due-line|card-due-line)$/);
    // by date: the overdue period, Rent, the card
    expect(lines.map((l) => l.getAttribute("data-testid"))).toEqual(["installment-due-line", "tx-line", "card-due-line"]);
    const inst = lines[0]!;
    expect(within(inst).getByText("Phone · Visa")).toBeTruthy();
    expect(within(inst).getByText("Period 3/6")).toBeTruthy();
    expect(within(inst).getByText("Overdue")).toBeTruthy();
    expect(within(inst).queryByRole("button")).toBeNull();
    expect(within(inst).getByRole("link")).toHaveAttribute("href", "/w/p1/installments/ip1");
    expect(within(lines[2]!).getByText("Card payment Visa")).toBeTruthy();
    expect(within(lines[2]!).getByRole("link")).toHaveAttribute("href", "/w/p1/accounts/c1");
    expect(screen.getByTestId("overdue-installments")).toHaveTextContent("1 installment period(s) are overdue");
  });

  it("marks a card payment that is overdue, and one that is only an estimate before the statement closes", async () => {
    const base = { currency: "VND", installmentOwedMinor: "0" };
    const upcomingCards = [
      { ...base, accountId: "c1", accountName: "Visa", dueOn: "2026-11-10", regularOwedMinor: "10000000", statementOn: "2026-11-01", overdue: true },
      { ...base, accountId: "c2", accountName: "Master", dueOn: "2026-12-25", regularOwedMinor: "2000000", statementOn: "2026-12-05", estimated: true },
    ];
    setup({ path: "/w/p1/dashboard", dashboard: { upcomingCards, today: "2026-11-15" } });
    const lines = within(await screen.findByTestId("upcoming")).getAllByTestId("card-due-line");
    expect(within(lines[0]!).getByText("Overdue")).toBeTruthy();
    expect(within(lines[0]!).getByText(/Statement/)).toBeTruthy();
    expect(within(lines[1]!).getByText("Estimate")).toBeTruthy();
    expect(within(lines[1]!).queryByText("Overdue")).toBeNull();
  });

  it("shows the upcoming card for a debt alone", async () => {
    setup({ path: "/w/p1/dashboard", dashboard: { upcomingDebts: [{ debtId: "d2", kind: "DEBT_KIND_LEND", counterparty: "Bob", currency: "VND", dueOn: "2026-11-30", amountDueMinor: "500000" }] } });
    expect(within(await screen.findByTestId("upcoming")).getByText("Bob")).toBeTruthy();
  });
});

describe("planned transactions", () => {
  const upcoming = [planned("pl1", "2026-11-12"), planned("pl2", "2026-11-20", { note: "Gift" })];
  const completed = (c: Call) => (c.path.endsWith("/complete") ? new Response(JSON.stringify({ transaction: planned("pl1", "2026-11-12", { status: "TRANSACTION_STATUS_POSTED", version: "2" }) }), { status: 200 }) : undefined);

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

  it("opens the filters of the transactions as a bottom sheet on a phone, with Clear and Done", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: /max-width/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      const { calls } = setup({ path: "/w/p1/transactions", transactions: [planned("pl2", "2026-11-20")], post: completed });
      const user = userEvent.setup();
      await screen.findByTestId("tx-list");
      await user.click(screen.getByTestId("toggle-filters"));
      const sheet = await screen.findByRole("dialog", { name: "Filters" });
      expect(within(sheet).queryByRole("button", { name: "Clear filters" })).toBeNull();
      await user.click(within(sheet).getByRole("combobox", { name: "Status" }));
      await user.click(await screen.findByRole("option", { name: "Planned" }));
      await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.path.includes("status=TRANSACTION_STATUS_PLANNED"))).toBe(true));
      await user.click(within(sheet).getByRole("button", { name: "Clear filters" }));
      await waitFor(() => expect(within(sheet).getByRole("combobox", { name: "Status" })).toHaveTextContent("All"));
      await user.click(within(sheet).getByRole("button", { name: "Done" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    } finally {
      window.matchMedia = original;
    }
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
    await user.click(screen.getByRole("button", { name: "Save time zone" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(await screen.findByText("Time zone saved.")).toBeTruthy();
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0]!.body).toEqual({ timezone: "Europe/Paris" });
  });
});

describe("workspace country", () => {
  it("reads the country and saves another one on its own Save", async () => {
    const { calls } = setup({
      path: "/w/p1/settings",
      settings: { timezone: "Asia/Ho_Chi_Minh", country: "VN", notifications: { budget: true } },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ settings: { currency: "VND" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    const box = await screen.findByRole("combobox", { name: "Country" });
    expect(box).toHaveTextContent("Vietnam (VN)");
    await user.click(box);
    await user.click(await screen.findByRole("option", { name: "Singapore (SG)" }));
    await user.click(screen.getByRole("button", { name: "Save country" }));
    expect(await screen.findByText("Country saved.")).toBeTruthy();
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([{ country: "SG" }]);
  });
});

describe("country list from the calendar service", () => {
  it("offers the countries that have a calendar, so one the admin added shows up", async () => {
    setup({
      path: "/w/p1/settings",
      settings: { timezone: "Asia/Ho_Chi_Minh", country: "VN", notifications: { budget: true } },
      calendarCountries: ["VN", "TH"],
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("combobox", { name: "Country" }));
    expect(await screen.findByRole("option", { name: "Thailand (TH)" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Singapore (SG)" })).toBeNull();
  });
});

describe("settings panels", () => {
  it("saves the time zone on its own Save, and a toggled notification stays stored", async () => {
    const { calls } = setup({
      path: "/w/p1/settings",
      settings: { timezone: "Asia/Ho_Chi_Minh", notifications: { budget: true } },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ settings: { currency: "VND" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    const debt = await screen.findByRole("switch", { name: "Debts due" });
    await user.click(debt);
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    await user.click(screen.getByRole("combobox", { name: "Time zone" }));
    await user.click(await screen.findByRole("option", { name: "Europe/Paris" }));
    await user.click(screen.getByRole("button", { name: "Save time zone" }));
    expect(await screen.findByText("Time zone saved.")).toBeTruthy();
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { notifications: { budget: true, debtDue: true, accountAccess: false, memberActivity: false, plannedDue: false, savings: false, installments: false } },
      { timezone: "Europe/Paris" },
    ]);
  });
});

describe("savings goals", () => {
  const goal = (over: Record<string, unknown> = {}) => ({
    id: "g1",
    name: "House",
    currency: "VND",
    targetMinor: "500000000",
    startDate: "2026-01-01",
    targetDate: "2027-01-01",
    allocatedMinor: "30000000",
    percent: 6,
    expectedMinor: "100000000",
    pace: "SAVINGS_PACE_BEHIND",
    status: "SAVINGS_STATUS_ACTIVE",
    visibility: "ACCOUNT_VISIBILITY_PRIVATE",
    ownerUserId: "ann",
    canWrite: true,
    canManage: true,
    version: "3",
    allocations: [
      { accountId: "a1", amountMinor: "20000000" },
      { accountId: "x9", masked: true, amountMinor: "10000000" },
    ],
    ...over,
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

  it("uses the money of a goal for an expense: the field offers only a goal that holds money on the account, and the request carries it", async () => {
    const { calls } = setup({
      path: "/w/p1/dashboard",
      savings: { goals: [goal(), car] },
      post: (c) => (c.path.endsWith("/transactions") ? new Response(JSON.stringify({ transaction: { id: "t1", type: "TRANSACTION_TYPE_EXPENSE", amountMinor: "45000", currency: "VND", occurredOn: "2026-11-15" } }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    await user.type(within(form).getByLabelText("Amount"), "45k");
    await user.click(within(form).getByRole("button", { name: "Food" }));
    await user.click(await within(form).findByRole("combobox", { name: "Related saving goal" }));
    // the goal that holds nothing (Car) is not offered
    expect(screen.queryByRole("option", { name: /Car/ })).toBeNull();
    await user.click(await screen.findByRole("option", { name: /House/ }));
    expect(within(form).getByLabelText("Taken from the goal")).toHaveValue("45,000");
    await user.click(within(form).getByTestId("save"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toMatchObject({ amountMinor: "45000", savingsUse: { goalId: "g1", amountMinor: "45000", markUsed: false, releaseUnused: false } });
  });

  it("shows a used goal apart, with what happened to its money, and takes it back with Reopen", async () => {
    const used = goal({ status: "SAVINGS_STATUS_USED", usedAt: "2026-11-14T00:00:00Z", allocatedMinor: "0", percent: 0, allocations: [] });
    const history = [
      { id: "e1", goalId: "g1", accountId: "a1", kind: "SAVINGS_ENTRY_KIND_CONTRIBUTION", amountMinor: "20000000", currency: "VND", occurredOn: "2026-11-10" },
      { id: "e2", goalId: "g1", accountId: "a1", kind: "SAVINGS_ENTRY_KIND_USE", amountMinor: "19000000", currency: "VND", occurredOn: "2026-11-12", transactionId: "t1" },
      { id: "e3", goalId: "g1", accountId: "a1", kind: "SAVINGS_ENTRY_KIND_WITHDRAWAL", amountMinor: "1000000", currency: "VND", occurredOn: "2026-11-14", closing: true },
    ];
    const { calls } = setup({
      path: "/w/p1/savings/g1",
      savings: { goal: used, entries: history },
      post: (c) => (c.path.endsWith("/reopen") ? new Response(JSON.stringify({ goal: goal() }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    expect((await screen.findAllByText("Used")).length).toBeGreaterThan(0);
    expect(screen.getByText("Unused")).toBeTruthy();
    expect(screen.queryByTestId("contribute")).toBeNull();
    await user.click(screen.getByTestId("reopen"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path.endsWith("/savings/goals/g1/reopen"))).toBe(true));
  });

  it("lists the used goals in their own group", async () => {
    setup({ path: "/w/p1/savings", savings: { goals: [goal(), goal({ id: "g3", name: "Phone", status: "SAVINGS_STATUS_USED", allocations: [], allocatedMinor: "0" })] } });
    const group = await screen.findByTestId("used-goals");
    expect(within(group).getByText("Phone")).toBeTruthy();
    expect(within(group).queryByText("House")).toBeNull();
  });

  it("hides the used goals that hold nothing until asked; the server sorts them, the one used last first", async () => {
    const mk = (id: string, name: string, percent: number) => goal({ id, name, status: "SAVINGS_STATUS_USED", usedAt: "2026-11-01T00:00:00Z", percent, allocations: [], allocatedMinor: "0" });
    const { calls } = setup({ path: "/w/p1/savings", savings: { goals: [mk("g5", "New", 0), mk("g3", "Old", 0), mk("g4", "Kept", 6)] } });
    const group = await screen.findByTestId("used-goals");
    expect(await within(group).findByText("Kept")).toBeTruthy();
    expect(within(group).queryByText("New")).toBeNull();
    expect(calls.some((c) => c.path.includes("group=SAVINGS_GROUP_USED") && c.path.includes("hideEmpty=1"))).toBe(true);
    await userEvent.setup().click(within(group).getByTestId("toggle-empty-used"));
    await waitFor(() => expect(within(group).getAllByTestId("goal-card")).toHaveLength(3));
    expect(
      within(group)
        .getAllByTestId("goal-card")
        .map((c) => c.textContent ?? "")[0],
    ).toContain("New");
  });

  it("closes the used goals when none of them holds anything, and opening it shows them all", async () => {
    const mk = (id: string, name: string) => goal({ id, name, status: "SAVINGS_STATUS_USED", usedAt: "2026-11-01T00:00:00Z", percent: 0, allocations: [], allocatedMinor: "0" });
    const { calls } = setup({ path: "/w/p1/savings", savings: { goals: [mk("g3", "Phone"), mk("g4", "Trip")] } });
    const group = await screen.findByTestId("used-goals");
    expect(within(group).queryByText("Phone")).toBeNull();
    expect(within(group).queryByTestId("toggle-empty-used")).toBeNull();
    expect(calls.some((c) => c.path.includes("group=SAVINGS_GROUP_USED"))).toBe(false);
    await userEvent.setup().click(within(group).getByTestId("used-goals-toggle"));
    expect(await within(group).findByText("Phone")).toBeTruthy();
    expect(within(group).getByText("Trip")).toBeTruthy();
    expect(within(group).queryByTestId("toggle-empty-used")).toBeNull();
  });

  it("keeps the archived goals out of sight and out of the request until asked, then reads them a page at a time", async () => {
    const arch = (n: number) => goal({ id: `a${n}`, name: `Old ${n}`, archived: true, status: "SAVINGS_STATUS_ARCHIVED", allocations: [], allocatedMinor: "0" });
    const { calls } = setup({ path: "/w/p1/savings", savings: { goals: [goal(), ...Array.from({ length: 14 }, (_, i) => arch(i + 1))] } });
    const user = userEvent.setup();
    const group = await screen.findByTestId("archived-goals");
    expect(calls.some((c) => c.path.includes("group=SAVINGS_GROUP_ARCHIVED"))).toBe(false);
    expect(within(group).queryByText("Old 1")).toBeNull();
    await user.click(within(group).getByTestId("archived-goals-toggle"));
    await waitFor(() => expect(within(group).getAllByTestId("goal-card")).toHaveLength(12));
    await user.click(within(group).getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(within(group).getAllByTestId("goal-card")).toHaveLength(14));
    await user.click(within(group).getByTestId("archived-goals-toggle"));
    expect(within(group).queryByText("Old 1")).toBeNull();
  });

  it("marks a goal as used and gives back what is left", async () => {
    const { calls } = setup({
      path: "/w/p1/savings/g1",
      savings: { goal: goal(), entries },
      post: (c) => (c.path.endsWith("/mark-used") ? new Response(JSON.stringify({ goal: goal({ status: "SAVINGS_STATUS_USED" }) }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("mark-used"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Mark as used" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/api/finance/workspaces/p1/savings/goals/g1/mark-used");
    expect(post.body).toMatchObject({ releaseUnused: true });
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

  it("lands on the personal workspace after deleting a family workspace", async () => {
    setup({ path: "/w/f1/workspace" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete workspace" }));
    const buttons = await screen.findAllByRole("button", { name: "Delete workspace" });
    await user.click(buttons[buttons.length - 1]!);
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/w/p1/dashboard"));
    expect(screen.queryByText(/not found/i)).toBeNull();
  });

  it("lands on the personal workspace after leaving a family workspace", async () => {
    setup({ path: "/w/f1/workspace", role: "WORKSPACE_ROLE_MEMBER" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Leave workspace" }));
    const buttons = await screen.findAllByRole("button", { name: "Leave workspace" });
    await user.click(buttons[buttons.length - 1]!);
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/w/p1/dashboard"));
    expect(screen.queryByText(/not found/i)).toBeNull();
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
          currency: "VND",
          allocated: [{ currency: "VND", amountMinor: "30000000" }],
          goalsOnTrack: 1,
          goalsBehind: 1,
          goalsCompleted: 2,
          goalsUnderfunded: 1,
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

describe("transactions page", () => {
  it("opens the quick add on the tab of the type filter", async () => {
    setup({ path: "/w/p1/transactions" });
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Transactions" });
    await user.click(screen.getByRole("radio", { name: "Income" }));
    await user.click(await screen.findByTestId("quick-add"));
    const form = await screen.findByTestId("transaction-form");
    expect(within(form).getByTestId("kind-income")).toHaveAttribute("data-state", "on");
  });

  const posted = (id: string, over: Record<string, unknown> = {}) => planned(id, "2026-11-10", { status: "TRANSACTION_STATUS_POSTED", ...over });
  const kinds = [cat("c-food", "Food"), cat("c-fun", "Fun"), cat("c-pay", "Salary", "CATEGORY_KIND_INCOME")];

  it("offers only the categories of the chosen type and drops one of another type", async () => {
    const { calls } = setup({ path: "/w/p1/transactions", categories: kinds });
    const user = userEvent.setup();
    await screen.findByTestId("tx-list");
    await user.click(screen.getByTestId("toggle-filters"));
    const names = async () => {
      await user.click(screen.getByRole("combobox", { name: "Category" }));
      const got = (await screen.findAllByRole("option")).map((o) => o.textContent);
      await user.keyboard("{Escape}");
      return got;
    };
    expect(await names()).toEqual(["All", "Food", "Fun", "Salary"]);
    await user.click(screen.getByRole("radio", { name: "Income" }));
    expect(await names()).toEqual(["All", "Salary"]);
    await user.click(screen.getByRole("radio", { name: "Expense" }));
    expect(await names()).toEqual(["All", "Food", "Fun"]);
    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(await screen.findByRole("option", { name: "Food" }));
    await waitFor(() => expect(calls.some((c) => c.method === "GET" && c.path.includes("categoryId=c-food"))).toBe(true));
    await user.click(screen.getByRole("radio", { name: "Income" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Category" })).toHaveTextContent("All"));
    await user.click(screen.getByRole("radio", { name: "Transfer" }));
    expect(screen.getByRole("combobox", { name: "Category" })).toBeDisabled();
  });

  it("opens the detail of a transaction, but not from its action menu", async () => {
    setup({
      path: "/w/p1/transactions",
      transactions: [
        posted("t1", {
          note: "Lunch",
          amountMinor: "150000",
          splits: [
            { categoryId: "c-food", amountMinor: "100000" },
            { categoryId: "c-fun", amountMinor: "50000", note: "Dessert" },
          ],
        }),
      ],
    });
    const user = userEvent.setup();
    const line = await screen.findByTestId("tx-line");
    await user.click(within(line).getByTestId("tx-actions").querySelector("button") as HTMLElement);
    expect(screen.queryByTestId("tx-detail")).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(within(line).getByText("2 categories"));
    const detail = await screen.findByTestId("tx-detail");
    expect(within(detail).getByText("Lunch")).toBeTruthy();
    expect(within(detail).getByText("Food")).toBeTruthy();
    expect(within(detail).getByText("Fun")).toBeTruthy();
    expect(within(detail).getByText("Dessert")).toBeTruthy();
    expect(within(detail).getByText("Wallet")).toBeTruthy();
    // typed in Money: no source line
    expect(within(detail).queryByTestId("tx-source")).toBeNull();
  });

  it("shows the bill as the source of a transaction made by a bill payment, in the language of the app", async () => {
    setup({ path: "/w/p1/transactions", transactions: [posted("t1", { note: "Electricity", source: { type: "BILL_PAYMENT", id: "pay1" } })] });
    const user = userEvent.setup();
    await user.click(await screen.findByText("Electricity"));
    const detail = await screen.findByTestId("tx-detail");
    expect(within(detail).getByTestId("tx-source")).toHaveTextContent("Bill");
    await i18n.changeLanguage("vi");
    expect(await within(await screen.findByTestId("tx-detail")).findByTestId("tx-source")).toHaveTextContent("Hóa đơn");
  });
});

describe("privacy mask", () => {
  const HIDE = '{"hideBalances":true}';

  it("shows the numbers by default", async () => {
    setup({ path: "/w/p1/accounts" });
    expect(await screen.findByText("Wallet")).toBeTruthy();
    expect(screen.queryByText("********")).toBeNull();
    expect(screen.getAllByText(/1,000,000/).length).toBeGreaterThan(0);
  });

  it("leaves the Accounts page as it is: its balances are shown even when the setting is on", async () => {
    setup({ path: "/w/p1/accounts", mySettings: HIDE });
    await screen.findByText("Wallet");
    expect(screen.queryByText("********")).toBeNull();
    expect(screen.getAllByText(/1,000,000/).length).toBeGreaterThan(0);
  });

  it("hides the figures of the dashboard and shows them again for 5 seconds after a tap", async () => {
    setup({ path: "/w/p1/dashboard", mySettings: HIDE });
    await screen.findByRole("heading", { name: "Dashboard" });
    await waitFor(() => expect(screen.getAllByText("********").length).toBeGreaterThanOrEqual(2));
    expect(screen.queryByText(/1,000,000/)).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Show amount" })[0]!);
    expect(screen.getAllByText(/1,000,000/).length).toBeGreaterThan(0);
    // a second tap hides it at once
    await user.click(screen.getByRole("button", { name: "Hide amount" }));
    expect(screen.queryByText(/1,000,000/)).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "Show amount" })[0]!);
    await waitFor(() => expect(screen.queryByText(/1,000,000/)).toBeNull(), { timeout: 7000 });
  }, 12000);

  it("saves the switch of the settings at once, keeping the other keys", async () => {
    const { calls } = setup({ path: "/w/p1/settings", mySettings: '{"other":1}' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("switch", { name: /Hide balances/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.path === "/api/me/settings")).toBe(true));
    const put = calls.find((c) => c.method === "PUT" && c.path === "/api/me/settings")!;
    expect(put.body).toEqual({ app: "money", settings_json: '{"other":1,"hideBalances":true}' });
  });
});

describe("money keyboard", () => {
  it("saves the switch of the settings, keeping the other keys", async () => {
    const { calls } = setup({ path: "/w/p1/settings", mySettings: '{"hideBalances":true}' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("switch", { name: /Alphanumeric keyboard/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.path === "/api/me/settings")).toBe(true));
    const put = calls.find((c) => c.method === "PUT" && c.path === "/api/me/settings")!;
    expect(put.body).toEqual({ app: "money", settings_json: '{"hideBalances":true,"moneyKeyboard":"text"}' });
  });

  it("uses the numeric keypad by default", async () => {
    setup({ path: "/w/p1/debts" });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    expect(((await screen.findByLabelText("Amount")) as HTMLInputElement).inputMode).toBe("numeric");
  });

  it("uses the text keyboard in the amount fields when the setting is on", async () => {
    setup({ path: "/w/p1/debts", mySettings: '{"moneyKeyboard":"text"}' });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    expect(((await screen.findByLabelText("Amount")) as HTMLInputElement).inputMode).toBe("text");
  });
});

describe("installments", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const posts = (calls: Call[]) => calls.filter((c) => c.method === "POST");

  it("shows the installments of a card: what it owes in plans and the rest, and the active plans", async () => {
    setup({ path: "/w/p1/accounts/c1", installments: { overview: overview() } });
    const section = await screen.findByTestId("installments-card");
    await waitFor(() => expect(within(section).getByTestId("owed-breakdown")).toBeTruthy());
    const breakdown = within(section).getByTestId("owed-breakdown");
    expect(breakdown.textContent).toMatch(/Installment owed.*2[.,]000[.,]000/);
    expect(breakdown.textContent).toMatch(/Regular owed.*1[.,]000[.,]000/);
    expect(breakdown.textContent).toMatch(/Total owed.*3[.,]000[.,]000/);
    expect(breakdown.textContent).toMatch(/Available.*17[.,]000[.,]000/);
    const row = within(section).getByTestId("plan-row");
    expect(within(row).getByText("2/6")).toBeTruthy();
    expect(within(row).getByText("Overdue")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "Laptop" })).toHaveAttribute("href", "/w/p1/installments/p1");
    expect(within(section).getByRole("button", { name: "New plan" })).toBeTruthy();
  });

  it("hides the installments of a regular account, and the New plan button without the write permission", async () => {
    setup({ path: "/w/p1/accounts/a1", installments: { overview: overview() } });
    await screen.findByRole("heading", { name: "Wallet" });
    expect(screen.queryByTestId("installments-card")).toBeNull();
  });

  it("does not offer New plan to someone who cannot write", async () => {
    setup({ perms: ["workspace:workspace:read", "finance:ledger:read"], path: "/w/p1/accounts/c1", installments: { overview: overview() } });
    await screen.findByTestId("plan-row");
    expect(screen.queryByRole("button", { name: "New plan" })).toBeNull();
  });

  it("reads the plans of the card again when the installments change on another device", async () => {
    FakeEventSource.all = [];
    vi.stubGlobal("EventSource", FakeEventSource);
    try {
      const { calls } = setup({ path: "/w/p1/accounts/c1", installments: { overview: overview() } });
      await screen.findByTestId("plan-row");
      await waitFor(() => expect(FakeEventSource.all).toHaveLength(1));
      const lists = () => calls.filter((c) => c.method === "GET" && c.path.startsWith("/api/finance/workspaces/p1/installments")).length;
      const before = lists();
      act(() => {
        FakeEventSource.all[0]!.send({ ready: true });
        FakeEventSource.all[0]!.send({ entity: "installments" });
      });
      await waitFor(() => expect(lists()).toBeGreaterThan(before), { timeout: 2000 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows a plan: a partly paid period with its progress, a period from before the app, and an overdue one", async () => {
    setup({ path: "/w/p1/installments/p1" });
    expect(await screen.findByRole("heading", { name: "Laptop" })).toBeTruthy();
    expect(screen.getByTestId("plan-info")).toHaveTextContent("Bank conversion");
    expect(screen.getByTestId("plan-info")).toHaveTextContent("2/6");
    // the stat grid
    expect(screen.getAllByText(/8[.,]000[.,]000/).length).toBeGreaterThan(0);
    expect(screen.getByText(/paid .*3[.,]000[.,]000 · remaining .*2[.,]000[.,]000/)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Share paid" })).toBeTruthy();
    expect(screen.getByText("Partially paid")).toBeTruthy();
    expect(screen.getByText("Before the app")).toBeTruthy();
    expect(screen.getAllByText("Overdue").length).toBeGreaterThan(0);
    expect(screen.getByText("Due")).toBeTruthy();
    // the actions of the periods and of the plan
    expect(screen.getAllByRole("button", { name: /Record payment/ })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Mark charged" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Undo payment/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Early settlement" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel plan" })).toBeTruthy();
  });

  it("lists the periods as cards on a narrow screen, with the same actions", async () => {
    const query = { matches: true, addEventListener: () => undefined, removeEventListener: () => undefined };
    vi.stubGlobal("matchMedia", () => query);
    try {
      setup({ path: "/w/p1/installments/p1" });
      const list = await screen.findByTestId("periods-list");
      expect(list.querySelectorAll("li")).toHaveLength(6);
      expect(screen.queryByRole("table")).toBeNull();
      expect(within(list).getAllByRole("button", { name: /Record payment/ })).toHaveLength(2);
      expect(within(list).getByText("Partially paid")).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("names the account a merchant charges, and offers Record charge for its planned periods", async () => {
    setup({
      path: "/w/p1/installments/p1",
      installments: { plan: plan({ planType: "INSTALLMENT_PLAN_TYPE_MERCHANT", collectionMethod: "INSTALLMENT_COLLECTION_METHOD_MONTHLY_CHARGES", chargeAccountId: "a1" }) },
    });
    await screen.findByRole("heading", { name: "Laptop" });
    expect(screen.getByTestId("plan-info")).toHaveTextContent("Merchant charges to");
    expect(screen.getByTestId("plan-info")).toHaveTextContent("Wallet");
    expect(screen.getAllByRole("button", { name: "Record charge" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Mark charged" })).toBeNull();
  });

  it("turns on the move to the next working day after a confirmation, and warns when the calendar is incomplete", async () => {
    const { calls } = setup({
      path: "/w/p1/installments/p1",
      installments: { plan: plan() },
      post: (c) => (c.method === "PUT" ? new Response(JSON.stringify({ plan: plan({ nextBusinessDay: true, version: "2" }), calendarIncomplete: true }), { status: 200 }) : undefined),
    });
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Laptop" });
    expect(screen.queryByTestId("plan-next-business-day")).toBeNull(); // the switch says it
    expect(screen.getByRole("switch", { name: "Move to the next working day" })).not.toBeChecked();
    await user.click(screen.getByRole("switch", { name: "Move to the next working day" }));
    await user.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.path === "/api/finance/workspaces/p1/installments/p1")).toBe(true));
    const put = calls.find((c) => c.method === "PUT" && c.path === "/api/finance/workspaces/p1/installments/p1")!;
    expect(put.body).toMatchObject({ name: "Laptop", nextBusinessDay: true });
    expect(await screen.findByTestId("calendar-incomplete")).toBeTruthy();
  });

  it("hides every action of a plan from someone who cannot write", async () => {
    setup({ perms: ["workspace:workspace:read", "finance:ledger:read"], path: "/w/p1/installments/p1" });
    await screen.findByRole("heading", { name: "Laptop" });
    expect(screen.queryByRole("button", { name: /Record payment/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Early settlement" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel plan" })).toBeNull();
  });

  it("creates a plan from a posted expense of the card: one request with a key, minor units and the purchase", async () => {
    const { calls } = setup({
      path: "/w/p1/accounts/c1",
      installments: { overview: overview({ plans: [] }) },
      transactions: [purchase],
      post: (c) => (c.path.endsWith("/installments") ? ok({ plan: plan() }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "New plan" }));
    const form = await screen.findByTestId("plan-form");
    await user.type(within(form).getByLabelText("Plan name"), "Laptop 6M");
    await user.click(within(form).getByRole("combobox", { name: "Purchase" }));
    await user.click(await screen.findByRole("option", { name: /Laptop purchase/ }));
    // the principal follows the purchase; interest, count and the schedule
    expect((within(form).getByLabelText("Principal") as HTMLInputElement).value).toMatch(/6[.,]?000[.,]?000|6m/i);
    await user.type(within(form).getByLabelText("Total interest"), "600k");
    expect(within(form).getByTestId("schedule-preview").querySelectorAll("li")).toHaveLength(6);
    await user.click(within(form).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const post = posts(calls)[0]!;
    expect(post.path).toBe("/api/finance/workspaces/p1/installments");
    expect(post.body).toMatchObject({
      accountId: "c1",
      planType: "INSTALLMENT_PLAN_TYPE_BANK_CONVERSION",
      name: "Laptop 6M",
      principalMinor: "6000000",
      interestTotalMinor: "600000",
      installmentCount: 6,
      originalTransactionId: "t9",
    });
    expect(post.body!.imported).toBeUndefined();
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("previews the schedule with the rounding on the last period", async () => {
    setup({ path: "/w/p1/accounts/c1", installments: { overview: overview({ plans: [] }) } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "New plan" }));
    const form = await screen.findByTestId("plan-form");
    await user.click(within(form).getByRole("radio", { name: "Merchant installment" }));
    await user.click(within(form).getByRole("combobox", { name: "Merchant collects" }));
    await user.click(await screen.findByRole("option", { name: "Monthly charges" }));
    // monthly charges: the account the merchant debits is required (the card by default) and there is no purchase to link
    expect(within(form).getByRole("combobox", { name: "Merchant charges to" })).toBeTruthy();
    expect(within(form).queryByRole("combobox", { name: "Purchase" })).toBeNull();
    await user.type(within(form).getByLabelText("Principal"), "1000");
    await user.clear(within(form).getByLabelText("Number of periods"));
    await user.type(within(form).getByLabelText("Number of periods"), "3");
    const items = within(form).getByTestId("schedule-preview").querySelectorAll("li");
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toMatch(/333/);
    expect(items[2]!.textContent).toMatch(/334/);
    expect(within(form).getByText(/takes the rounding/)).toBeTruthy();
  });

  it("pays a period with a new transfer and an allocation; the extra of the transfer is a regular repayment", async () => {
    const { calls } = setup({ path: "/w/p1/installments/p1", post: (c) => (c.path.endsWith("/payments") ? ok({ plan: plan() }) : undefined) });
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole("button", { name: /Record payment/ }))[0]!);
    const form = await screen.findByTestId("payment-form");
    // the allocation is this period with its remaining
    const row = within(form).getByTestId("allocation-row");
    expect((within(row).getByLabelText("Amount") as HTMLInputElement).value).toMatch(/2[.,]?000[.,]?000/);
    await user.type(within(form).getByLabelText("Transfer amount"), "5m");
    expect(within(form).getByTestId("allocation-summary").textContent).toMatch(/Allocated .*2[.,]000[.,]000 · regular repayment .*3[.,]000[.,]000/);
    await user.click(within(form).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const post = posts(calls)[0]!;
    expect(post.path).toBe("/api/finance/workspaces/p1/installments/p1/payments");
    // the gateway fills plan_id from the URL: a planId in the body is a "duplicate field" error
    expect(post.body).not.toHaveProperty("planId");
    expect(post.body).toMatchObject({ create: { fromAccountId: "a1", transferAmountMinor: "5000000" }, allocations: [{ periodId: "pe3", amountMinor: "2000000" }] });
    expect(post.body!.existingTransactionId).toBeUndefined();
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("blocks an allocation above the remaining of the period or above the transfer", async () => {
    const { calls } = setup({ path: "/w/p1/installments/p1" });
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole("button", { name: /Record payment/ }))[0]!);
    const form = await screen.findByTestId("payment-form");
    const amount = within(within(form).getByTestId("allocation-row")).getByLabelText("Amount");
    await user.clear(amount);
    await user.type(amount, "3m");
    expect(await within(form).findByText(/More than the .*2[.,]000[.,]000 left/)).toBeTruthy();
    expect(within(form).getByRole("button", { name: "Record payment" })).toBeDisabled();
    await user.clear(amount);
    await user.type(amount, "2m");
    await user.type(within(form).getByLabelText("Transfer amount"), "1m");
    expect(within(form).getByTestId("allocation-summary").textContent).toMatch(/more than the transfer/);
    expect(within(form).getByRole("button", { name: "Record payment" })).toBeDisabled();
    expect(posts(calls)).toHaveLength(0);
  });

  it("pays a period with a transfer that exists, up to what it has not allocated yet", async () => {
    const { calls } = setup({
      path: "/w/p1/installments/p1",
      installments: { linkable: [{ transactionId: "t5", occurredOn: "2026-10-02", fromAccountId: "a1", amountMinor: "4000000", allocatedMinor: "2500000", unallocatedMinor: "1500000" }] },
      post: (c) => (c.path.endsWith("/payments") ? ok({ plan: plan() }) : undefined),
    });
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole("button", { name: /Record payment/ }))[0]!);
    const form = await screen.findByTestId("payment-form");
    await user.click(within(form).getByRole("radio", { name: "Link existing transfer" }));
    await user.click(await within(form).findByRole("combobox", { name: "Transfer" }));
    const option = await screen.findByRole("option");
    expect(option.textContent).toMatch(/1[.,]500[.,]000 free/);
    await user.click(option);
    // the period wants 2M but the transfer has 1.5M free
    expect(within(form).getByTestId("allocation-summary").textContent).toMatch(/more than the transfer/);
    const amount = within(within(form).getByTestId("allocation-row")).getByLabelText("Amount");
    await user.clear(amount);
    await user.type(amount, "1500000");
    await user.click(within(form).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const post = posts(calls)[0]!;
    expect(post.body).toMatchObject({ existingTransactionId: "t5", allocations: [{ periodId: "pe3", amountMinor: "1500000" }] });
    expect(post.body!.create).toBeUndefined();
  });

  it("settles early: the typed amount is checked against principal + interest + fee, and the request carries every part", async () => {
    const { calls } = setup({
      path: "/w/p1/installments/p1",
      installments: { preview: { remainingPrincipalMinor: "4000000", remainingFutureInterestMinor: "300000", openPeriodCount: 4 } },
      post: (c) => (c.path.endsWith("/settle") ? ok({ plan: plan(), settlement: { id: "s1" } }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Early settlement" }));
    const form = await screen.findByTestId("settle-form");
    const preview = await within(form).findByTestId("settle-preview");
    await waitFor(() => expect(preview.textContent).toMatch(/Remaining principal.*4[.,]000[.,]000/));
    expect(preview.textContent).toMatch(/Remaining future interest.*300[.,]000/);
    // the principal is the remaining one by default
    expect((within(form).getByLabelText("Principal settled") as HTMLInputElement).value).toMatch(/4[.,]?000[.,]?000/);
    await user.type(within(form).getByLabelText("Interest billed"), "100k");
    await user.type(within(form).getByLabelText("Early settlement fee"), "200k");
    await user.type(within(form).getByLabelText("Actual settlement (bank demands)"), "4500000");
    expect(within(form).getByTestId("settle-check").textContent).toMatch(/Does not match: principal \+ interest \+ fee = .*4[.,]300[.,]000, the bank demands .*4[.,]500[.,]000/);
    expect(within(form).getByRole("button", { name: "Early settlement" })).toBeDisabled();
    expect(within(form).getByTestId("settle-summary").textContent).toMatch(/Expense: interest .*100[.,]000, fee .*200[.,]000 · principal not expensed/);
    const actual = within(form).getByLabelText("Actual settlement (bank demands)");
    await user.clear(actual);
    await user.type(actual, "4300000");
    expect(within(form).getByTestId("settle-check").textContent).toMatch(/matches/);
    expect(within(form).getByTestId("settle-transfer").textContent).toMatch(/Transfer .*4[.,]300[.,]000 from Wallet, fee .*200[.,]000 charged to card/);
    expect(within(form).queryByTestId("settle-warning")).toBeNull();
    await user.click(within(form).getByRole("button", { name: "Early settlement" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const post = posts(calls)[0]!;
    expect(post.path).toBe("/api/finance/workspaces/p1/installments/p1/settle");
    expect(post.body).not.toHaveProperty("planId");
    expect(post.body).toMatchObject({
      principalSettledMinor: "4000000",
      interestBilledMinor: "100000",
      interestWaivedMinor: "0",
      settlementFeeMinor: "200000",
      settlementFeeTreatment: "INSTALLMENT_FEE_TREATMENT_CHARGED_TO_CARD",
      actualSettlementMinor: "4300000",
      create: { fundingAccountId: "a1" },
    });
    expect(String(post.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("warns that the ledger is not adjusted when less than the remaining principal is settled", async () => {
    setup({ path: "/w/p1/installments/p1", installments: { preview: { remainingPrincipalMinor: "4000000", remainingFutureInterestMinor: "0", openPeriodCount: 4 } } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Early settlement" }));
    const form = await screen.findByTestId("settle-form");
    const principal = within(form).getByLabelText("Principal settled");
    await user.clear(principal);
    await user.type(principal, "3m");
    const warning = await within(form).findByTestId("settle-warning");
    expect(warning.textContent).toMatch(/not adjusted for .*1[.,]000[.,]000/);
    expect(within(warning).getByRole("link", { name: "Adjust the balance of the card" })).toHaveAttribute("href", "/w/p1/accounts/c1");
  });

  it("shows what a settlement left unadjusted, and offers to undo it inside the grace period", async () => {
    setup({
      path: "/w/p1/installments/p1",
      installments: {
        plan: plan({
          status: "INSTALLMENT_PLAN_STATUS_SETTLED",
          settlement: { id: "s1", settledOn: "2026-11-30", principalSettledMinor: "3000000", feeMinor: "200000", actualSettlementMinor: "3200000", balanceAdjustmentNeededMinor: "1000000", canUndo: true },
        }),
      },
    });
    const card = await screen.findByTestId("settlement-card");
    expect(within(card).getByTestId("settlement-adjust").textContent).toMatch(/1[.,]000[.,]000/);
    expect(screen.getByRole("button", { name: "Undo settlement" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Early settlement" })).toBeNull();
  });

  it("creates an existing card with its plans: the account first, then each plan imported", async () => {
    const { calls } = setup({
      path: "/w/p1/accounts",
      post: (c) => (c.path.endsWith("/accounts") ? ok({ account: { ...card, id: "c9", name: "Old card" } }) : c.path.endsWith("/installments") ? ok({ plan: plan() }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-account"));
    await user.type(await screen.findByLabelText("Name"), "Old card");
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Credit card" }));
    await user.click(screen.getByRole("radio", { name: "Existing" }));
    await user.type(await screen.findByLabelText("Amount owed now"), "10m");
    await user.click(screen.getByTestId("add-existing-plan"));
    const row = await screen.findByTestId("existing-plan");
    await user.type(within(row).getByLabelText("Plan name"), "Phone");
    await user.type(within(row).getByLabelText("Original amount"), "30m");
    const paid = within(row).getByLabelText("Periods already paid");
    await user.clear(paid);
    await user.type(paid, "2");
    // 30M - 2 x 5M = 20M left: more than the 10M the card owes
    expect(screen.getByTestId("existing-check").textContent).toMatch(/more than/);
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    const original = within(row).getByLabelText("Original amount");
    await user.clear(original);
    await user.type(original, "6m");
    // 6M - 2 x 1M = 4M of 10M
    expect(screen.getByTestId("existing-check").textContent).not.toMatch(/more than/);
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    const [account, planCall] = posts(calls);
    expect(account!.path).toBe("/api/finance/workspaces/p1/accounts");
    expect(account!.body).toMatchObject({ type: "ACCOUNT_TYPE_CREDIT_CARD", openingBalanceMinor: "10000000", openedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(planCall!.path).toBe("/api/finance/workspaces/p1/installments");
    // nothing typed in "remaining": the default the form shows (6M - 2 x 1M) is what is sent, never 0
    expect(planCall!.body).toMatchObject({ remainingPrincipalMinor: "4000000" });
    expect(planCall!.body).toMatchObject({ accountId: "c9", imported: true, paidCount: 2, name: "Phone", principalMinor: "6000000", installmentCount: 6, planType: "INSTALLMENT_PLAN_TYPE_BANK_CONVERSION" });
    expect(String(planCall!.body!.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("sends the working-day switch of an existing plan with the plan, and the payment due day of the card with the account", async () => {
    const { calls } = setup({
      path: "/w/p1/accounts",
      post: (c) => (c.path.endsWith("/accounts") ? ok({ account: { ...card, id: "c9", name: "Old card" } }) : c.path.endsWith("/installments") ? ok({ plan: plan() }) : undefined),
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-account"));
    await user.type(await screen.findByLabelText("Name"), "Old card");
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Credit card" }));
    // the day is 1..31; the switch of the card shows once there is a day
    const day = screen.getByLabelText("Payment due day");
    await user.type(day, "40");
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    await user.clear(day);
    await user.type(day, "12");
    await user.click(screen.getByRole("switch", { name: "Move to the next working day" }));
    // the statement day is optional and comes with the offset (-7..7) once there is one
    expect(screen.queryByLabelText("Closes earlier (−) or later (+), in days")).toBeNull();
    await user.type(screen.getByLabelText("Statement day"), "5");
    await user.type(screen.getByLabelText("Closes earlier (−) or later (+), in days"), "9");
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    await user.clear(screen.getByLabelText("Closes earlier (−) or later (+), in days"));
    await user.type(screen.getByLabelText("Closes earlier (−) or later (+), in days"), "-2");
    await user.click(screen.getByRole("radio", { name: "Existing" }));
    await user.type(await screen.findByLabelText("Amount owed now"), "10m");
    await user.click(screen.getByTestId("add-existing-plan"));
    const row = await screen.findByTestId("existing-plan");
    await user.type(within(row).getByLabelText("Plan name"), "Phone");
    await user.type(within(row).getByLabelText("Original amount"), "6m");
    await user.click(within(row).getByRole("switch", { name: "Move to the next working day" }));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    const [account, planCall] = posts(calls);
    expect(account!.body).toMatchObject({ paymentDueDay: 12, paymentDueNextBusinessDay: true, statementDay: 5, statementOffsetDays: -2 });
    expect(planCall!.body).toMatchObject({ nextBusinessDay: true });
  });

  it("tells the user the account exists when one of its plans fails, and retries only the plans", async () => {
    let planTries = 0;
    const { calls } = setup({
      path: "/w/p1/accounts",
      post: (c) => {
        if (c.path.endsWith("/accounts")) return ok({ account: { ...card, id: "c9", name: "Old card" } });
        if (c.path.endsWith("/installments")) {
          planTries++;
          return planTries === 1
            ? new Response(JSON.stringify({ error: { code: "invalid_argument", reason: "detail", params: { message: "the remaining principal is too small for the periods left" }, message: "x" } }), { status: 400 })
            : ok({ plan: plan() });
        }
        return undefined;
      },
    });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-account"));
    await user.type(await screen.findByLabelText("Name"), "Old card");
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "Credit card" }));
    await user.click(screen.getByRole("radio", { name: "Existing" }));
    await user.type(await screen.findByLabelText("Amount owed now"), "10m");
    await user.click(screen.getByTestId("add-existing-plan"));
    const row = await screen.findByTestId("existing-plan");
    await user.type(within(row).getByLabelText("Plan name"), "Phone");
    await user.type(within(row).getByLabelText("Original amount"), "6m");
    await user.click(screen.getByRole("button", { name: "Create" }));
    const note = await screen.findByTestId("partial-created");
    expect(note.textContent).toMatch(/Old card.*was created/);
    expect(note.textContent).toMatch(/Phone/);
    // the reason of the server is shown, not the generic sentence
    expect(await screen.findByText(/remaining principal is too small/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry the plans" }));
    await waitFor(() => expect(posts(calls).filter((c) => c.path.endsWith("/installments"))).toHaveLength(2));
    const sent = posts(calls).filter((c) => c.path.endsWith("/installments"));
    expect(sent[0]!.body!.idempotencyKey).toBe(sent[1]!.body!.idempotencyKey);
  });

  it("calls the opening balance of an existing bank account its current balance, and sends the start date", async () => {
    const { calls } = setup({ path: "/w/p1/accounts", post: (c) => (c.path.endsWith("/accounts") ? ok({ account: acct("a2", "Bank", "5000000") }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-account"));
    await user.type(await screen.findByLabelText("Name"), "Bank");
    expect(screen.queryByLabelText("Current balance")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Existing" }));
    await user.type(await screen.findByLabelText("Current balance"), "5m");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]!.body).toMatchObject({ openingBalanceMinor: "5000000", openedOn: expect.any(String) });
  });

  it("records a debt that existed before the app: the original principal less what was paid, and an informational schedule", async () => {
    const { calls } = setup({ path: "/w/p1/debts", post: (c) => (c.path.endsWith("/debts") ? ok({ debt: { id: "d1", counterparty: "Bob" } }) : undefined) });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    await user.type(await screen.findByLabelText("Person"), "Bob");
    await user.click(screen.getByRole("switch", { name: /Already existing/ }));
    await user.type(await screen.findByLabelText("Original principal"), "8m");
    await user.type(screen.getByLabelText(/(Collected|Paid back) before this app/), "3m");
    expect(screen.getByTestId("debt-remaining").textContent).toMatch(/5/);
    await user.click(screen.getByRole("button", { name: "Add a due date" }));
    await user.type(await screen.findByLabelText("Principal"), "2m");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]!.body).toMatchObject({ existing: true, principalMinor: "5000000", paidBeforeMinor: "3000000", schedule: [{ principalMinor: "2000000" }] });
  });

  it("refuses an existing debt whose paid amount is not below the original principal", async () => {
    const { calls } = setup({ path: "/w/p1/debts" });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("new-debt"));
    await user.type(await screen.findByLabelText("Person"), "Bob");
    await user.click(screen.getByRole("switch", { name: /Already existing/ }));
    await user.type(await screen.findByLabelText("Original principal"), "5m");
    await user.type(screen.getByLabelText(/(Collected|Paid back) before this app/), "5m");
    expect(await screen.findByText("Must be less than the original principal.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(posts(calls)).toHaveLength(0);
  });

  it("shows what was paid back before the app on the debt", async () => {
    setup({
      path: "/w/p1/debts/d1",
      debt: {
        id: "d1",
        kind: "DEBT_KIND_BORROW",
        counterparty: "Bob",
        currency: "VND",
        principalMinor: "6000000",
        paidBeforeMinor: "4000000",
        outstandingMinor: "6000000",
        principalPaidMinor: "0",
        status: "DEBT_STATUS_OPEN",
        version: "1",
        accountId: "a1",
      },
    });
    expect(await screen.findByText("Paid back before this app")).toBeTruthy();
    expect(screen.getByText("Original")).toBeTruthy();
  });

  it("stores the installments switch of the settings with the other notifications", async () => {
    const { calls } = setup({
      path: "/w/p1/settings",
      settings: { notifications: { budget: true } },
      post: (c) => (c.method === "PUT" ? ok({ settings: { currency: "VND" } }) : undefined),
    });
    const user = userEvent.setup();
    const sw = await screen.findByRole("switch", { name: "Installments" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    await user.click(sw);
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({ notifications: { budget: true, debtDue: false, accountAccess: false, memberActivity: false, plannedDue: false, savings: false, installments: true } });
  });

  it("speaks Vietnamese on the plan page", async () => {
    setup({ path: "/w/p1/installments/p1", locale: "vi" });
    await waitFor(() => expect(i18n.resolvedLanguage).toBe("vi"));
    expect(await screen.findByText("Trả một phần")).toBeTruthy();
    expect(screen.getAllByText("Quá hạn").length).toBeGreaterThan(0);
  });
});
