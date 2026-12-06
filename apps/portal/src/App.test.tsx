import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider, todayIn } from "@huponx/ui-kit";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import i18n from "./i18n";
import { addDays } from "./lib/evn";
import { allowedOf } from "./test-rules";

interface Call {
  method: string;
  url: string;
  body?: Record<string, unknown>;
}
type Answer = { status?: number; json?: unknown } | undefined;

const APPS = JSON.stringify([
  { name: "Dict", url: "https://dict.example.com", can: "GET /api/dictionary/saved", widget: "dict-review" },
  { name: "Bill", url: "https://bill.example.com", can: "bill.invoices" },
  { name: "Money", url: "https://money.example.com", can: "finance.ledger", widget: "finance-summary" },
]);

const account = { id: "u1", email: "ann@example.com", name: "Ann", locale: "en", roles: ["member"], theme: "light" };

function renderApp(perms: string[], route = "/", answer: (c: Call) => Answer = () => undefined, profile: Partial<Me> = {}) {
  const calls: Call[] = [];
  const me: Me = { sub: "u1", name: "Ann", email: "ann@example.com", roles: ["member"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z", ...profile };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = String(url);
      const method = init?.method ?? "GET";
      if (u.endsWith("/auth/me")) return new Response(JSON.stringify(me), { status: 200 });
      // the registry is read before the review counts; it is not a call the tests count
      if (u.endsWith("/api/dictionary/dictionaries")) return new Response(JSON.stringify({ groups: [{ id: "en", dictionaries: [] }] }), { status: 200 });
      if (u.endsWith("/api/ui-style")) return new Response(JSON.stringify({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } }), { status: 200 });
      const call: Call = { method, url: u.replace("https://api.example.com", ""), body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined };
      calls.push(call);
      const a = answer(call);
      if (a) return new Response(JSON.stringify(a.json ?? {}), { status: a.status ?? 200 });
      if (call.url === "/api/me" && method === "GET") return new Response(JSON.stringify({ user: account }), { status: 200 });
      if (call.url === "/api/me" && method === "PUT") return new Response(JSON.stringify({ user: { ...account, ...call.body } }), { status: 200 });
      return new Response("{}", { status: 200 });
    },
    navigate: () => undefined,
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  });
  render(
    <ThemeProvider>
      <StyleProvider>
        <AuthProvider client={client}>
          <MemoryRouter initialEntries={[route]}>
            <App />
          </MemoryRouter>
        </AuthProvider>
      </StyleProvider>
    </ThemeProvider>,
  );
  return calls;
}

beforeEach(() => {
  window.__env__ = { API_BASE: "https://api.example.com", APPS };
  localStorage.clear();
});
afterEach(async () => {
  delete window.__env__;
  await i18n.changeLanguage("en");
});

describe("home", () => {
  it("greets the user and shows the apps the roles allow", async () => {
    renderApp(["dictionary:word:read"]);
    expect(await screen.findByRole("heading", { name: "Hello, Ann" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Dict" })).toHaveAttribute("href", "https://dict.example.com/");
    expect(screen.queryByText("dict.example.com")).toBeNull(); // the card shows the name, not the address
    expect(screen.queryByRole("link", { name: "Open Bill" })).toBeNull();
    expect(screen.queryByText(/Admin/)).toBeNull();
  });

  it("shows the Bill card to a user with the billing permission", async () => {
    renderApp(["dictionary:word:read", "bill:invoice:read"]);
    expect(await screen.findByRole("link", { name: "Open Bill" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Dict" })).toBeInTheDocument();
  });

  it("says so when there is no app for the account", async () => {
    renderApp([]);
    expect(await screen.findByTestId("no-apps")).toHaveTextContent("There are no applications for this account yet.");
  });

  it("shows no app, without failing, when APPS is broken", async () => {
    window.__env__ = { API_BASE: "https://api.example.com", APPS: "not json" };
    renderApp(["*"]);
    expect(await screen.findByTestId("no-apps")).toBeInTheDocument();
  });

  it("falls back to the e-mail when the account has no name", async () => {
    renderApp([], "/", () => undefined, { name: undefined });
    expect(await screen.findByRole("heading", { name: "Hello, ann@example.com" })).toBeInTheDocument();
  });
});

describe("home Dict panel", () => {
  const REVIEW = "/api/dictionary/review?group=en&limit=1";
  const queue =
    (q: Record<string, unknown>) =>
    (c: Call): Answer =>
      c.url === REVIEW ? { json: q } : undefined;

  it("shows the three counts, the saved words and a start link to /review", async () => {
    const calls = renderApp(["dictionary:word:read"], "/", queue({ newCount: 3, learningCount: "2", dueCount: 12, totalCount: "40", cards: [{ word: "x" }] }));
    expect(await screen.findByTestId("dict-new")).toHaveTextContent("3");
    expect(screen.getByTestId("dict-learning")).toHaveTextContent("2");
    expect(screen.getByTestId("dict-toReview")).toHaveTextContent("12");
    expect(screen.getByText("40 saved words")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start reviewing" })).toHaveAttribute("href", "https://dict.example.com/review");
    expect(screen.getByRole("link", { name: "Open Dict" })).toHaveAttribute("href", "https://dict.example.com/");
    expect(calls.filter((c) => c.url === REVIEW)).toHaveLength(1);
  });

  it("shows 10000+ for a capped count and the held cards", async () => {
    renderApp(["dictionary:word:read"], "/", queue({ newCount: 10000, totalCount: 12000, countsCapped: true, newHeld: 5, dueHeld: 2 }));
    expect(await screen.findByTestId("dict-new")).toHaveTextContent("10000+");
    expect(screen.getByText("5 new words and 2 review cards are waiting behind today's limits.")).toBeInTheDocument();
  });

  it("says the user is caught up and when to come back", async () => {
    renderApp(["dictionary:word:read"], "/", queue({ totalCount: 8, nextDueAt: new Date(Date.now() + 5 * 3600_000 + 60_000).toISOString() }));
    expect(await screen.findByText("You are all caught up.")).toBeInTheDocument();
    expect(screen.getByText("Come back in 5 h.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Start reviewing" })).toBeNull();
  });

  it("offers Dict when there is no saved word", async () => {
    renderApp(["dictionary:word:read"], "/", queue({}));
    expect(await screen.findByText("No saved words yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Look up a word" })).toHaveAttribute("href", "https://dict.example.com/");
  });

  it("keeps the link to the app when the counts fail", async () => {
    renderApp(["dictionary:word:read"], "/", (c) => (c.url === REVIEW ? { status: 403, json: { message: "no" } } : undefined));
    expect(await screen.findByTestId("dict-unavailable")).toHaveTextContent("The numbers could not be loaded.");
    expect(screen.getByRole("link", { name: "Open Dict" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hello, Ann" })).toBeInTheDocument();
  });

  it("is not shown, nor called, without the permission", async () => {
    const calls = renderApp(["bill:invoice:read"]);
    await screen.findByRole("link", { name: "Open Bill" });
    expect(screen.queryByTestId("dict-panel")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/dictionary"))).toBe(false);
  });

  it("keeps a card without widget plain, and reads the counts again when the tab is shown", async () => {
    window.__env__ = { API_BASE: "https://api.example.com", APPS: JSON.stringify([{ name: "Dict", url: "https://dict.example.com" }]) };
    const plain = renderApp([]);
    await screen.findByRole("link", { name: "Open Dict" });
    expect(plain.some((c) => c.url.startsWith("/api/dictionary"))).toBe(false);
  });

  it("reads the counts again when the tab becomes visible", async () => {
    let n = 1;
    const calls = renderApp(["dictionary:word:read"], "/", (c) => (c.url === REVIEW ? { json: { newCount: n++, totalCount: 5 } } : undefined));
    expect(await screen.findByTestId("dict-new")).toHaveTextContent("1");
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(screen.getByTestId("dict-new")).toHaveTextContent("2"));
    expect(calls.filter((c) => c.url === REVIEW)).toHaveLength(2);
  });

  it("speaks Vietnamese", async () => {
    renderApp(["dictionary:word:read"], "/", (c) => (c.url === "/api/me" ? { json: { user: { ...account, locale: "vi" } } } : queue({ newCount: 1, totalCount: 1 })(c)));
    expect(await screen.findByText("Cần ôn tập")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bắt đầu ôn" })).toBeInTheDocument();
  });
});

describe("home Money panel", () => {
  const WS = "/api/workspaces";
  const DASH = /^\/api\/finance\/workspaces\/p1\/dashboard\?month=\d{4}-\d{2}$/;
  const workspaces = {
    workspaces: [
      { id: "f1", kind: "WORKSPACE_KIND_FAMILY", name: "Home" },
      { id: "p1", kind: "WORKSPACE_KIND_PERSONAL" },
    ],
  };
  const dashboard =
    (d: Record<string, unknown>) =>
    (c: Call): Answer =>
      c.url === WS ? { json: workspaces } : DASH.test(c.url) ? { json: d } : undefined;
  const money = (amountMinor: string) => [{ currency: "VND", amountMinor }];
  const PERMS = ["finance:ledger:read", "workspace:workspace:read"];

  it("masks net worth until tapped when the user hides balances, and leaves spent and the budget alone", async () => {
    const withSetting =
      (settingsJson: string) =>
      (c: Call): Answer =>
        c.url === "/api/me/settings?app=money" ? { json: { settingsJson } } : dashboard({ currency: "VND", netWorth: money("5000000"), expense: money("750000") })(c);
    renderApp(PERMS, "/", withSetting('{"hideBalances":true}'));
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("********");
    expect(screen.getByTestId("finance-spent")).toHaveTextContent("750,000");
    await userEvent.setup().click(screen.getByRole("button", { name: "Show amount" }));
    expect(screen.getByTestId("finance-networth")).toHaveTextContent("5,000,000");
  });

  it("shows net worth when the setting is off or missing", async () => {
    renderApp(PERMS, "/", (c) => (c.url === "/api/me/settings?app=money" ? { json: { settingsJson: '{"hideBalances":false}' } } : dashboard({ currency: "VND", netWorth: money("5000000") })(c)));
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("5,000,000");
  });

  it("shows net worth, spent and the budget bar of the personal workspace", async () => {
    const calls = renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("5000000"), expense: money("750000"), workspaceBudget: { hasBudget: true, budgetMinor: "1000000", spentMinor: "750000" } }));
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("5,000,000");
    expect(screen.getByTestId("finance-spent")).toHaveTextContent("750,000");
    expect(screen.getByText(/of .*1,000,000/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Budget used" })).toBeInTheDocument();
    expect(screen.queryByTestId("finance-overdue")).toBeNull();
    expect(screen.getByRole("link", { name: "Open Money" })).toHaveAttribute("href", "https://money.example.com/?workspace=p1");
    expect(screen.getByRole("button", { name: "Add transaction" })).toBeInTheDocument();
    // the workspace is the one of the sidebar: the widget has no picker of its own
    expect(screen.getByRole("heading", { name: "Hello, Ann" }).parentElement).toHaveTextContent("Workspace: Personal");
    expect(screen.queryByRole("combobox", { name: "Workspace" })).toBeNull();
    expect(calls.filter((c) => DASH.test(c.url))).toHaveLength(1);
  });

  it("follows the workspace chosen in the sidebar", async () => {
    const FAM = /^\/api\/finance\/workspaces\/f1\/dashboard\?month=/;
    const answer = (c: Call): Answer => (c.url === WS ? { json: workspaces } : DASH.test(c.url) ? { json: { currency: "VND", netWorth: money("111") } } : FAM.test(c.url) ? { json: { currency: "VND", netWorth: money("222") } } : undefined);
    renderApp(PERMS, "/", answer);
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("111");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await user.click(await screen.findByTestId("workspace-f1"));
    await waitFor(() => expect(screen.getByTestId("finance-networth")).toHaveTextContent("222"));
    expect(screen.getByRole("heading", { name: "Hello, Ann" }).parentElement).toHaveTextContent("Workspace: Home");
    expect(localStorage.getItem("workspace:last:u1")).toBe("f1");
  });

  it("opens on the workspace used the last time", async () => {
    localStorage.setItem("workspace:last:u1", "f1");
    renderApp(PERMS, "/", (c) => (c.url === WS ? { json: workspaces } : /workspaces\/f1\/dashboard/.test(c.url) ? { json: { currency: "VND", netWorth: money("222") } } : undefined));
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("222");
  });

  describe("quick add", () => {
    const quick = {
      expenseCategories: [{ id: "c1", name: "Food", systemKey: "food" }],
      incomeCategories: [{ id: "c2", name: "Salary" }],
      accounts: [{ account: { id: "a1", name: "Cash", currency: "VND", balanceMinor: "1500000" }, lastUsed: true }],
      currency: "VND",
    };
    const answer = (c: Call): Answer => (c.url === WS ? { json: workspaces } : DASH.test(c.url) ? { json: { currency: "VND", netWorth: money("1") } } : c.url === "/api/finance/workspaces/p1/quick-add" ? { json: quick } : undefined);

    it("creates an expense with the basics and links to the full form", async () => {
      const calls = renderApp(PERMS, "/", answer);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Add transaction" }));
      expect(await screen.findByRole("link", { name: "More details" })).toHaveAttribute("href", "https://money.example.com/w/p1/transactions/new");
      await user.type(screen.getByLabelText("Amount"), "45k");
      expect(screen.getByRole("combobox", { name: "Account" })).toHaveTextContent("1,500,000");
      await user.click(screen.getByRole("button", { name: "Food" }));
      await user.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
      const post = calls.find((c) => c.method === "POST")!;
      expect(post.url).toBe("/api/finance/workspaces/p1/transactions");
      expect(post.body).toMatchObject({ type: "TRANSACTION_TYPE_EXPENSE", accountId: "a1", amountMinor: "45000", splits: [{ categoryId: "c1", amountMinor: "45000" }] });
      await waitFor(() => expect(screen.queryByTestId("quick-add-form")).toBeNull());
      expect(calls.filter((c) => DASH.test(c.url))).toHaveLength(2); // the numbers are read again
    });

    it("takes the keyboard of the amount from the setting of the user", async () => {
      renderApp(PERMS, "/", (c) => (c.url === "/api/me/settings?app=money" ? { json: { settingsJson: '{"moneyKeyboard":"text"}' } } : answer(c)));
      await userEvent.setup().click(await screen.findByRole("button", { name: "Add transaction" }));
      expect((screen.getByLabelText("Amount") as HTMLInputElement).inputMode).toBe("text");
    });

    it("names a built-in category in the language of the account, a name the user gave first", async () => {
      const named = {
        ...quick,
        expenseCategories: [
          { id: "c1", name: "Food", systemKey: "food" },
          { id: "c3", name: "Rent", systemKey: "home", names: { vi: "Tiền nhà" } },
          { id: "c4", name: "Pets" },
        ],
      };
      renderApp(PERMS, "/", (c) => (c.url === "/api/me" ? { json: { user: { ...account, locale: "vi" } } } : c.url === "/api/finance/workspaces/p1/quick-add" ? { json: named } : answer(c)));
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Thêm giao dịch" }));
      expect(await screen.findByRole("button", { name: "Ăn uống" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tiền nhà" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Pets" })).toBeInTheDocument();
    });

    it("writes a mistake under its field", async () => {
      renderApp(PERMS, "/", answer);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Add transaction" }));
      const form = await screen.findByTestId("quick-add-form");
      await user.type(within(form).getByLabelText("Amount"), "45k");
      await user.click(within(form).getByRole("button", { name: "Save" }));
      const group = within(form).getByRole("group", { name: "Category" });
      expect(group.parentElement).toContainElement(within(form).getByRole("alert"));
      await user.click(within(form).getByRole("button", { name: "Food" }));
      expect(within(form).queryByRole("alert")).toBeNull();
    });

    it("shows six chips and the rest behind More, with a search", async () => {
      const many = { ...quick, expenseCategories: Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}` })) };
      const calls = renderApp(PERMS, "/", (c) => (c.url === "/api/finance/workspaces/p1/quick-add" ? { json: many } : answer(c)));
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Add transaction" }));
      expect(await screen.findByRole("button", { name: "Cat 5" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cat 6" })).toBeNull();
      await user.click(screen.getByTestId("more-categories"));
      expect(screen.getByTestId("more-categories")).toHaveTextContent("More (6)");
      await user.type(screen.getByRole("searchbox", { name: "Search categories" }), "cat 10");
      await user.click(within(screen.getByTestId("category-list")).getByRole("button", { name: /Cat 10/ }));
      // the chosen one takes the place of the last chip
      expect(screen.getByRole("button", { name: "Cat 10", pressed: true })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cat 5" })).toBeNull();
      expect(calls.some((c) => c.method === "POST")).toBe(false);
    });

    it("asks for an amount and a category before it writes", async () => {
      const calls = renderApp(PERMS, "/", answer);
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Add transaction" }));
      await user.click(await screen.findByRole("button", { name: "Save" }));
      expect(await screen.findByText("Enter an amount.")).toBeInTheDocument();
      expect(calls.some((c) => c.method === "POST")).toBe(false);
    });
  });

  it("says there is no budget, and warns about overdue debts only when there are some", async () => {
    renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), overdueDebts: 2 }));
    expect(await screen.findByText("No budget set for this month.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByTestId("finance-overdue")).toHaveTextContent("2 overdue debts");
  });

  describe("next debt", () => {
    const debt = { debtId: "d1", counterparty: "Bank A", currency: "VND", dueOn: "2026-12-20", amountDueMinor: "1500000", period: "5/240" };
    it("shows the next debt due with its period, not as a warning", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingDebts: [debt, { ...debt, debtId: "d2", counterparty: "Other" }] }));
      const line = await screen.findByTestId("finance-next-debt");
      expect(line).toHaveTextContent("Pay debt to Bank A");
      expect(line).toHaveTextContent("₫1,500,000");
      expect(line).toHaveTextContent("Period 5/240");
      expect(line).toHaveTextContent(/12\/20\/2026|20\/12\/2026/);
      expect(line).toHaveAttribute("data-overdue", "false");
      expect(line).not.toHaveTextContent("Overdue");
      expect(screen.queryByText(/Other/)).toBeNull();
    });
    it("warns when the next debt is overdue, next to the overdue count", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), overdueDebts: 1, upcomingDebts: [{ ...debt, period: "", overdue: true }] }));
      const line = await screen.findByTestId("finance-next-debt");
      expect(line).toHaveAttribute("data-overdue", "true");
      expect(line).toHaveTextContent("Overdue");
      expect(line).not.toHaveTextContent("Period");
      expect(screen.getByTestId("finance-overdue")).toHaveTextContent("1 overdue debt");
    });
    it("is hidden when there is no debt due", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingDebts: [] }));
      await screen.findByTestId("finance-networth");
      expect(screen.queryByTestId("finance-next-debt")).toBeNull();
    });
  });

  describe("to pay this month", () => {
    it("shows what is to be paid by the end of the month and of what, only the kinds that have something", async () => {
      renderApp(
        PERMS,
        "/",
        dashboard({
          currency: "VND",
          netWorth: money("1"),
          dueThisMonth: [
            { currency: "VND", cardsMinor: "6000000", installmentsMinor: "1500000" },
            { currency: "USD", cardsMinor: "9" },
          ],
        }),
      );
      expect(await screen.findByTestId("finance-month-due-total")).toHaveTextContent("₫7,500,000");
      const split = screen.getByTestId("finance-month-due-split");
      expect(split).toHaveTextContent("Cards ₫6,000,000 · Installments ₫1,500,000");
      expect(split).not.toHaveTextContent("Loans");
    });
    it("shows nothing when nothing is due this month", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1") }));
      await screen.findByTestId("finance-networth");
      expect(screen.queryByTestId("finance-month-due")).toBeNull();
    });
  });

  describe("installments and cards", () => {
    it("warns about overdue installment periods only when there are some", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), overdueInstallments: 2 }));
      expect(await screen.findByTestId("finance-overdue-installments")).toHaveTextContent("2 overdue installment periods");
    });
    it("shows the next installment period of a plan, soonest first and marked when overdue", async () => {
      const inst = { planId: "ip1", accountId: "c1", planName: "Phone", accountName: "Visa", currency: "VND", dueOn: "2026-12-01", remainingMinor: "5000000", period: "3/6", overdue: true };
      const card = { accountId: "c1", accountName: "Visa", currency: "VND", dueOn: "2026-12-20", regularOwedMinor: "8000000" };
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingInstallments: [inst, { ...inst, planId: "ip2", planName: "Other" }], upcomingCards: [card] }));
      const row = await screen.findByTestId("finance-next-installment");
      expect(row).toHaveTextContent("Phone · Visa");
      expect(row).toHaveTextContent("Period 3/6");
      expect(row).toHaveTextContent("₫5,000,000");
      expect(row).toHaveAttribute("data-overdue", "true");
      expect(screen.queryByText(/Other/)).toBeNull();
      // by date: the overdue period first, then the card
      const rows = screen.getAllByTestId(/^finance-next-/);
      expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual(["finance-next-installment", "finance-next-card"]);
    });
    it("adds a link to Money with how many dues are behind the first of each kind", async () => {
      const debt = { debtId: "d1", counterparty: "Bank A", currency: "VND", dueOn: "2026-12-20", amountDueMinor: "1500000" };
      const inst = { planId: "ip1", accountId: "c1", planName: "Phone", accountName: "Visa", currency: "VND", dueOn: "2026-12-21", remainingMinor: "5000000", period: "3/6" };
      const card = { accountId: "c1", accountName: "Visa", currency: "VND", dueOn: "2026-12-22", regularOwedMinor: "8000000" };
      // 3 debts, 2 installment plans and 1 card are 6 dues; 3 rows show (one of each kind), so 3 more
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingDebts: [debt], upcomingDebtsTotal: 3, upcomingInstallments: [inst], upcomingInstallmentsTotal: 2, upcomingCards: [card], upcomingCardsTotal: 1 }));
      const more = await screen.findByTestId("finance-more-due");
      expect(more).toHaveTextContent("+3 more");
      expect(more).toHaveAttribute("href", expect.stringMatching(/\/dashboard$/));
    });
    it("counts every due, not each kind on its own, when a kind has none to show", async () => {
      const debt = { debtId: "d1", counterparty: "Bank A", currency: "VND", dueOn: "2026-12-20", amountDueMinor: "1500000" };
      // 4 dues in all and only the debt row shows: 3 more
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingDebts: [debt], upcomingDebtsTotal: 4 }));
      expect(await screen.findByTestId("finance-more-due")).toHaveTextContent("+3 more");
    });
    it("shows no more-link when there is one of each", async () => {
      const debt = { debtId: "d1", counterparty: "Bank A", currency: "VND", dueOn: "2026-12-20", amountDueMinor: "1500000" };
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingDebts: [debt], upcomingDebtsTotal: 1 }));
      await screen.findByTestId("finance-next-debt");
      expect(screen.queryByTestId("finance-more-due")).toBeNull();
    });
    it("marks a card payment that is overdue", async () => {
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingCards: [{ accountId: "c1", accountName: "Visa", currency: "VND", dueOn: "2026-11-25", regularOwedMinor: "10000000", overdue: true }] }));
      const row = await screen.findByTestId("finance-next-card");
      expect(row).toHaveAttribute("data-overdue", "true");
      expect(row).toHaveTextContent("Overdue");
    });
    it("shows the next card payment, the first of the list", async () => {
      const due = { accountId: "c1", accountName: "Visa", currency: "VND", dueOn: "2026-12-20", regularOwedMinor: "8000000" };
      renderApp(PERMS, "/", dashboard({ currency: "VND", netWorth: money("1"), upcomingCards: [due, { ...due, accountId: "c2", accountName: "Other" }] }));
      expect(await screen.findByTestId("finance-next-card")).toHaveTextContent("Pay card Visa");
      expect(screen.getByTestId("finance-next-card")).toHaveTextContent("₫8,000,000");
      expect(screen.queryByText(/Other/)).toBeNull();
      expect(screen.queryByTestId("finance-overdue-installments")).toBeNull();
    });
  });

  it("keeps the link to the app when the numbers fail", async () => {
    renderApp(PERMS, "/", (c) => (DASH.test(c.url) ? { status: 403, json: { message: "no" } } : c.url === WS ? { json: workspaces } : undefined));
    expect(await screen.findByTestId("finance-unavailable")).toHaveTextContent("The numbers could not be loaded.");
    expect(screen.getByRole("link", { name: "Open Money" })).toBeInTheDocument();
  });

  it("is not shown, nor called, without the permission", async () => {
    const calls = renderApp(["bill:invoice:read"]);
    await screen.findByRole("link", { name: "Open Bill" });
    expect(screen.queryByTestId("finance-panel")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/finance") || c.url === WS)).toBe(false);
  });

  it("reads the numbers again when the tab becomes visible", async () => {
    let n = 1;
    const calls = renderApp(PERMS, "/", (c) => (c.url === WS ? { json: workspaces } : DASH.test(c.url) ? { json: { currency: "VND", netWorth: money(String(n++ * 1000)) } } : undefined));
    expect(await screen.findByTestId("finance-networth")).toHaveTextContent("1,000");
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(screen.getByTestId("finance-networth")).toHaveTextContent("2,000"));
    expect(calls.filter((c) => DASH.test(c.url))).toHaveLength(2);
  });

  it("speaks Vietnamese", async () => {
    renderApp(PERMS, "/", (c) => (c.url === "/api/me" ? { json: { user: { ...account, locale: "vi" } } } : dashboard({ currency: "VND", netWorth: money("1") })(c)));
    expect(await screen.findByText("Tài sản ròng")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thêm giao dịch" })).toBeInTheDocument();
  });
});

describe("profile", () => {
  it("shows the e-mail and the roles read only, and saves the name through PUT /api/me", async () => {
    const calls = renderApp([], "/profile");
    const name = await screen.findByLabelText("Name");
    expect(screen.getByLabelText("E-mail")).toBeDisabled();
    expect(screen.getByText("member")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.clear(name);
    await user.type(name, "Ann Lee");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Profile saved.")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "PUT")).toMatchObject({ url: "/api/me", body: { name: "Ann Lee", locale: "en", theme: "light" } });
  });

  it("changes the language of the interface once saved", async () => {
    renderApp([], "/profile", (c) => (c.method === "PUT" ? { json: { user: { ...account, locale: "vi" } } } : undefined));
    await screen.findByLabelText("Name");
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    await user.click(await screen.findByRole("option", { name: "Tiếng Việt" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(i18n.resolvedLanguage).toBe("vi"));
    expect(await screen.findByRole("button", { name: "Lưu" })).toBeInTheDocument();
  });

  it("removes the picture through PUT /api/me/avatar", async () => {
    const calls = renderApp([], "/profile", (c) => (c.method === "GET" && c.url === "/api/me" ? { json: { user: { ...account, avatar: "data:image/png;base64,AAAA" } } } : undefined));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Remove picture" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Profile saved.");
    expect(calls.find((c) => c.url === "/api/me/avatar")).toMatchObject({ method: "PUT", body: {} });
  });
});

describe("security", () => {
  async function fill(current: string, next: string, again: string) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Current password"), current);
    await user.type(screen.getByLabelText("New password (at least 12 characters)"), next);
    await user.type(screen.getByLabelText("Repeat the new password"), again);
    await user.click(screen.getByRole("button", { name: "Change password" }));
  }

  it("does not call the server when the two new passwords differ", async () => {
    const calls = renderApp([], "/security");
    await fill("old-password-1", "new-password-12", "new-password-13");
    expect(await screen.findByText("The two passwords are not the same.")).toBeInTheDocument();
    expect(calls.filter((c) => c.url === "/api/me/password")).toHaveLength(0);
  });

  it("changes the password and offers to sign in again", async () => {
    const calls = renderApp([], "/security");
    await fill("old-password-1", "new-password-12", "new-password-12");
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(calls.find((c) => c.url === "/api/me/password")).toMatchObject({ method: "POST", body: { current_password: "old-password-1", new_password: "new-password-12" } });
    expect(screen.getByRole("button", { name: "Sign in again" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Current password")).toBeNull();
  });

  it("shows the wrong current password in the language of the interface", async () => {
    const wrong = (c: Call): Answer => (c.url === "/api/me/password" ? { status: 400, json: { error: { code: "invalid_argument", reason: "wrong_current_password", message: "the current password is wrong" } } } : undefined);
    renderApp([], "/security", wrong);
    await fill("bad", "new-password-12", "new-password-12");
    expect(await screen.findByText("The current password is wrong.")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toBeInTheDocument(); // the form stays
  });

  it("translates the error to Vietnamese", async () => {
    await i18n.changeLanguage("vi");
    // the language of the account wins once the profile is read, so the account speaks Vietnamese too
    const wrong = (c: Call): Answer =>
      c.url === "/api/me/password"
        ? { status: 400, json: { error: { code: "invalid_argument", reason: "wrong_current_password", message: "the current password is wrong" } } }
        : c.url === "/api/me" && c.method === "GET"
          ? { json: { user: { ...account, locale: "vi" } } }
          : undefined;
    renderApp([], "/security", wrong);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Mật khẩu hiện tại"), "bad");
    await user.type(screen.getByLabelText("Mật khẩu mới (ít nhất 12 ký tự)"), "new-password-12");
    await user.type(screen.getByLabelText("Nhập lại mật khẩu mới"), "new-password-12");
    await user.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
    expect(await screen.findByText("Mật khẩu hiện tại không đúng.")).toBeInTheDocument();
  });

  const mfaSetup =
    (verify: Answer = { json: { recoveryCodes: ["aaaa-bbbb-cccc", "dddd-eeee-ffff"] } }) =>
    (c: Call): Answer =>
      c.url === "/api/me/mfa" && c.method === "GET" ? { json: {} } : c.url === "/api/me/mfa/setup" ? { json: { qr: "data:image/png;base64,AAAA", secret: "JBSWY3DP" } } : c.url === "/api/me/mfa" && c.method === "POST" ? verify : undefined;

  it("sets MFA up in three steps: connect the authenticator, verify it, save the recovery codes", async () => {
    const calls = renderApp([], "/security", mfaSetup());
    const user = userEvent.setup();
    // nothing starts until the user asks: no QR code and no setup call yet
    const setUp = await screen.findByRole("button", { name: "Set up" });
    expect(screen.queryByAltText("QR code")).toBeNull();
    expect(calls.filter((c) => c.url === "/api/me/mfa/setup")).toHaveLength(0);
    await user.click(setUp);

    // 1. connect
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Connect authenticator" })).toBeInTheDocument();
    expect(dialog.getByText("Scan the QR code using your authenticator app.")).toBeInTheDocument();
    expect(dialog.getByAltText("QR code")).toHaveAttribute("src", "data:image/png;base64,AAAA");
    // the key to type stays hidden until the user cannot scan
    expect(dialog.queryByText("JBSWY3DP")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Can't scan the QR code? Show setup key" }));
    expect(dialog.getByText("JBSWY3DP")).toBeInTheDocument();
    expect(dialog.getByRole("listitem", { current: "step" })).toHaveTextContent("Connect");
    expect(dialog.queryByLabelText("Code")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Next" }));

    // 2. verify
    expect(dialog.getByRole("heading", { name: "Verify your authenticator" })).toBeInTheDocument();
    expect(dialog.getByRole("listitem", { current: "step" })).toHaveTextContent("Verify");
    await user.type(dialog.getByLabelText("Code"), "123456");
    await user.click(dialog.getByRole("button", { name: "Turn on" }));
    expect(calls.find((c) => c.method === "POST" && c.url === "/api/me/mfa")?.body).toEqual({ code: "123456" });

    // 3. save the codes: Done waits for the confirmation, and the step cannot be closed by accident
    expect(await dialog.findByText("aaaa-bbbb-cccc")).toBeInTheDocument();
    expect(dialog.getByRole("heading", { name: "Save recovery codes" })).toBeInTheDocument();
    expect(dialog.getByRole("listitem", { current: "step" })).toHaveTextContent("Save codes");
    expect(dialog.queryByRole("button", { name: "Close" })).toBeNull();
    expect(dialog.getByRole("button", { name: "Done" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(dialog.getByRole("checkbox"));
    await user.click(dialog.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("goes back from the verification to the QR code", async () => {
    renderApp([], "/security", mfaSetup());
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Set up" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Next" }));
    await user.click(dialog.getByRole("button", { name: "Back" }));
    expect(dialog.getByAltText("QR code")).toBeInTheDocument();
  });

  it("cancels a pending setup and goes back to Set up", async () => {
    renderApp([], "/security", mfaSetup());
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Set up" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Next" }));
    await user.type(dialog.getByLabelText("Code"), "12");
    await user.click(dialog.getByRole("button", { name: "Back" }));
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByAltText("QR code")).toBeNull();
    expect(screen.getByRole("button", { name: "Set up" })).toBeInTheDocument();
  });

  it("shows the translated error of a wrong first code and stays on the verification", async () => {
    renderApp([], "/security", mfaSetup({ status: 400, json: { error: { code: "invalid_argument", reason: "invalid_mfa_code", message: "the code is wrong" } } }));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Set up" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Next" }));
    await user.type(dialog.getByLabelText("Code"), "000000");
    await user.click(dialog.getByRole("button", { name: "Turn on" }));
    expect(await dialog.findByText("Wrong code. Check the clock of your device and try again.")).toBeInTheDocument();
    expect(dialog.getByRole("heading", { name: "Verify your authenticator" })).toBeInTheDocument();
  });

  const mfaOn = (c: Call): Answer => (c.url === "/api/me/mfa" && c.method === "GET" ? { json: { enabled: true, recoveryCodesLeft: 7 } } : c.url === "/api/me/mfa/setup" ? { json: { qr: "data:image/png;base64,AAAA", secret: "JBSWY3DP" } } : undefined);

  /** Opens the menu of the MFA row and picks an item. */
  async function pickMfa(user: ReturnType<typeof userEvent.setup>, item: string) {
    await user.click(await screen.findByRole("button", { name: "Authenticator actions" }));
    await user.click(await screen.findByRole("menuitem", { name: item }));
    return within(await screen.findByRole("dialog"));
  }

  it("shows MFA as a row with a menu, and no form", async () => {
    renderApp([], "/security", mfaOn);
    const row = await screen.findByTestId("mfa-row");
    expect(within(row).getByText("Authenticator app")).toBeInTheDocument();
    expect(within(row).getByText("Recovery codes left: 7")).toBeInTheDocument();
    expect(screen.queryByLabelText("Code or recovery code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Turn off" })).toBeNull();
  });

  it("disables MFA: the dialog confirms first, the password and a code are asked only after that", async () => {
    const calls = renderApp([], "/security", mfaOn);
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Disable MFA");
    expect(dialog.getByText(/Turn off multi-factor authentication\?/)).toBeInTheDocument();
    expect(dialog.queryByLabelText("Password")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    expect(calls.some((c) => c.url === "/api/me/mfa/disable")).toBe(false);
    await user.type(dialog.getByLabelText("Password"), "my-password-123");
    await user.type(dialog.getByLabelText("Code or recovery code"), "123456");
    await user.click(dialog.getByRole("button", { name: "Disable MFA" }));
    await waitFor(() => expect(calls.find((c) => c.url === "/api/me/mfa/disable")).toMatchObject({ method: "POST", body: { password: "my-password-123", code: "123456" } }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the dialog and shows the error when the re-authentication is refused", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa/disable" ? { status: 400, json: { error: { code: "invalid_argument", reason: "wrong_current_password", message: "x" } } } : mfaOn(c)));
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Disable MFA");
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    await user.type(dialog.getByLabelText("Password"), "bad");
    await user.type(dialog.getByLabelText("Code or recovery code"), "123456");
    await user.click(dialog.getByRole("button", { name: "Disable MFA" }));
    expect(await dialog.findByText("The current password is wrong.")).toBeInTheDocument();
  });

  it("changes the authenticator: re-authenticates, turns the old one off and goes on to the setup wizard", async () => {
    const calls = renderApp([], "/security", mfaOn);
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Change authenticator");
    expect(dialog.getByText(/stops working now/)).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    await user.type(dialog.getByLabelText("Password"), "pw");
    await user.type(dialog.getByLabelText("Code or recovery code"), "123456");
    await user.click(dialog.getByRole("button", { name: "Change authenticator" }));
    // the wizard of the new authenticator opens with its QR code
    expect(await screen.findByAltText("QR code")).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(screen.getByRole("heading", { name: "Connect authenticator" })).toBeInTheDocument();
    expect(calls.map((c) => c.url).filter((u) => u.startsWith("/api/me/mfa/"))).toEqual(["/api/me/mfa/disable", "/api/me/mfa/setup"]);
  });

  it("generates new recovery codes: confirm, password and an app code, then the codes are shown once", async () => {
    let status = 7;
    const calls = renderApp([], "/security", (c) => {
      if (c.url === "/api/me/mfa/recovery-codes") {
        status = 10;
        return { json: { recoveryCodes: ["new1-aaaa-bbbb", "new2-cccc-dddd"] } };
      }
      return c.url === "/api/me/mfa" && c.method === "GET" ? { json: { enabled: true, recoveryCodesLeft: status } } : mfaOn(c);
    });
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Generate new recovery codes");
    expect(dialog.getByText(/The current ones stop working at once/)).toBeInTheDocument();
    expect(dialog.queryByLabelText("Password")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    expect(calls.some((c) => c.url === "/api/me/mfa/recovery-codes")).toBe(false);
    await user.type(dialog.getByLabelText("Password"), "my-password-123");
    expect(dialog.queryByLabelText("Code or recovery code")).toBeNull();
    await user.type(dialog.getByLabelText("Code from your authenticator app"), "123456");
    await user.click(dialog.getByRole("button", { name: "Generate new codes" }));
    await waitFor(() => expect(calls.find((c) => c.url === "/api/me/mfa/recovery-codes")).toMatchObject({ method: "POST", body: { password: "my-password-123", code: "123456" } }));

    // the codes are shown once, without the setup steps; Done waits for the confirmation
    const wizard = within(await screen.findByRole("dialog"));
    expect(await wizard.findByText("new1-aaaa-bbbb")).toBeInTheDocument();
    expect(wizard.getByRole("heading", { name: "Save recovery codes" })).toBeInTheDocument();
    expect(wizard.queryByRole("listitem", { current: "step" })).toBeNull();
    expect(wizard.getByRole("button", { name: "Done" })).toBeDisabled();
    const before = calls.filter((c) => c.url === "/api/me/mfa" && c.method === "GET").length;
    await user.click(wizard.getByRole("checkbox"));
    await user.click(wizard.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(calls.filter((c) => c.url === "/api/me/mfa" && c.method === "GET").length).toBeGreaterThan(before));
    expect(await screen.findByText("Recovery codes left: 10")).toBeInTheDocument();
  });

  it("keeps the dialog and shows the error when the app code is wrong while generating codes", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa/recovery-codes" ? { status: 400, json: { error: { code: "invalid_argument", reason: "invalid_mfa_code", message: "x" } } } : mfaOn(c)));
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Generate new recovery codes");
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    await user.type(dialog.getByLabelText("Password"), "pw");
    await user.type(dialog.getByLabelText("Code from your authenticator app"), "000000");
    await user.click(dialog.getByRole("button", { name: "Generate new codes" }));
    expect(await dialog.findByText("Wrong code. Check the clock of your device and try again.")).toBeInTheDocument();
    expect(screen.queryByText("Save recovery codes")).toBeNull();
  });

  it("lets a user with required MFA generate new codes but not turn it off or change it", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa" && c.method === "GET" ? { json: { enabled: true, forced: true, recoveryCodesLeft: 7 } } : mfaOn(c)));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Authenticator actions" }));
    expect(await screen.findByRole("menuitem", { name: "Generate new recovery codes" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Disable MFA" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Change authenticator" })).toBeNull();
  });

  it("warns when only a few recovery codes are left, and offers new ones", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa" && c.method === "GET" ? { json: { enabled: true, recoveryCodesLeft: 2 } } : mfaOn(c)));
    const user = userEvent.setup();
    expect(await screen.findByText("Running low on recovery codes: 2 left.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Generate new codes" }));
    expect(within(await screen.findByRole("dialog")).getByText(/The current ones stop working at once/)).toBeInTheDocument();
  });

  it("does not warn while there are enough recovery codes", async () => {
    renderApp([], "/security", mfaOn);
    await screen.findByTestId("mfa-row");
    expect(screen.queryByText(/Running low/)).toBeNull();
  });

  it("cancelling the dialog changes nothing", async () => {
    const calls = renderApp([], "/security", mfaOn);
    const user = userEvent.setup();
    const dialog = await pickMfa(user, "Disable MFA");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some((c) => c.url === "/api/me/mfa/disable")).toBe(false);
  });

  it("says it when MFA is required for the account, and offers only the recovery codes", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa" && c.method === "GET" ? { json: { enabled: true, forced: true, recoveryCodesLeft: 7 } } : undefined));
    expect(await screen.findByText("It is required for your account and cannot be turned off.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Authenticator actions" })).toBeInTheDocument();
  });

  it("hides the card when MFA is turned off on the server", async () => {
    renderApp([], "/security", (c) => (c.url === "/api/me/mfa" ? { status: 400, json: { error: { code: "failed_precondition", reason: "mfa_disabled_on_server", message: "off" } } } : undefined));
    await screen.findByLabelText("Current password");
    await waitFor(() => expect(screen.queryByText("Multi-factor authentication")).toBeNull());
  });
});

describe("security: passkeys", () => {
  const rows = [
    { id: "p1", name: "Laptop", createdAt: "1792000000", lastUsedAt: "1793000000", synced: true },
    { id: "p2", name: "Phone", createdAt: "1792000100" },
  ];
  const optionsJson = JSON.stringify({ publicKey: { challenge: "AQID", rp: { name: "Example", id: "localhost" }, user: { id: "BAUG", name: "ann@example.com", displayName: "Ann" } } });
  const credential = { id: "cred", rawId: new ArrayBuffer(1), type: "public-key", toJSON: () => ({ id: "cred", type: "public-key", response: {} }) };
  let list = rows;

  function browser(create: unknown = vi.fn().mockResolvedValue(credential)) {
    vi.stubGlobal("PublicKeyCredential", function () {});
    Object.defineProperty(navigator, "credentials", { value: { create, get: vi.fn() }, configurable: true });
    return create as ReturnType<typeof vi.fn>;
  }
  const security = (extra?: (c: Call) => Answer) =>
    renderApp([], "/security", (c) => {
      const own = extra?.(c);
      if (own) return own;
      if (c.url === "/api/me/passkeys" && c.method === "GET") return { json: { passkeys: list, max: 20 } };
      if (c.url === "/api/me/passkeys/begin") return { json: { ceremonyId: "cer1", optionsJson } };
      return undefined;
    });
  beforeEach(() => {
    list = rows;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "credentials");
  });

  it("lists the passkeys with what each is", async () => {
    browser();
    security();
    const items = await screen.findAllByTestId("passkey-row");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText("Laptop")).toBeInTheDocument();
    expect(within(items[0]!).getByText(/Synced/)).toBeInTheDocument();
    expect(within(items[1]!).getByText(/This device only/)).toBeInTheDocument();
    expect(within(items[1]!).getByText(/Never used/)).toBeInTheDocument();
  });

  it("is not shown when the server has passkeys turned off", async () => {
    browser();
    renderApp([], "/security", (c) => (c.url === "/api/me/passkeys" ? { status: 404, json: { error: { code: "not_found", reason: "passkeys_off", message: "off" } } } : undefined));
    await screen.findByLabelText("Current password");
    await waitFor(() => expect(screen.queryByTestId("passkeys")).toBeNull());
  });

  /** Opens the menu of the row and picks an item. */
  async function pick(user: ReturnType<typeof userEvent.setup>, row: HTMLElement, item: string) {
    await user.click(within(row).getByRole("button", { name: /^Actions for / }));
    await user.click(await screen.findByRole("menuitem", { name: item }));
    return screen.findByRole("dialog");
  }

  it("has no rename and delete buttons in the rows, only a menu", async () => {
    browser();
    security();
    const [first] = await screen.findAllByTestId("passkey-row");
    expect(within(first!).queryByRole("button", { name: "Rename" })).toBeNull();
    expect(within(first!).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(first!).getByRole("button", { name: "Actions for Laptop" })).toBeInTheDocument();
  });

  it("adds a passkey: a dialog names it, the password comes only after Continue, then the prompt of the browser", async () => {
    const create = browser();
    const calls = security((c) => {
      if (c.url === "/api/me/passkeys" && c.method === "POST") {
        list = [...rows, { id: "p3", name: "Work key", createdAt: "1793100000" }];
        return { json: { passkey: list[2] } };
      }
      return undefined;
    });
    const user = userEvent.setup();
    await screen.findAllByTestId("passkey-row");
    // no form, no password field on the page
    expect(screen.queryByLabelText("Confirm with your password")).toBeNull();
    await user.click(within(screen.getByTestId("passkeys")).getByRole("button", { name: "Add a passkey" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByLabelText("Confirm with your password")).toBeNull();
    await user.type(dialog.getByLabelText("Name of the passkey"), "Work key");
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    expect(calls.some((c) => c.url === "/api/me/passkeys/begin")).toBe(false); // nothing asked of the server yet
    await user.type(dialog.getByLabelText("Confirm with your password"), "pw");
    await user.click(dialog.getByRole("button", { name: "Create passkey" }));
    expect(await screen.findByText("Passkey added.")).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(1);
    expect(calls.find((c) => c.url === "/api/me/passkeys/begin")?.body).toEqual({ password: "pw" });
    const finish = calls.find((c) => c.url === "/api/me/passkeys" && c.method === "POST");
    expect(finish?.body).toMatchObject({ ceremony_id: "cer1", name: "Work key" });
    expect(JSON.parse(String(finish?.body?.credential_json))).toMatchObject({ id: "cred" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findAllByTestId("passkey-row")).toHaveLength(3);
  });

  it("shows the translated error of a wrong password in the dialog and does not open the prompt", async () => {
    const create = browser();
    security((c) => (c.url === "/api/me/passkeys/begin" ? { status: 400, json: { error: { code: "invalid_argument", reason: "wrong_current_password", message: "x" } } } : undefined));
    const user = userEvent.setup();
    await screen.findAllByTestId("passkey-row");
    await user.click(within(screen.getByTestId("passkeys")).getByRole("button", { name: "Add a passkey" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    await user.type(dialog.getByLabelText("Confirm with your password"), "bad");
    await user.click(dialog.getByRole("button", { name: "Create passkey" }));
    expect(await dialog.findByText("The current password is wrong.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("adds nothing when the prompt of the browser is dismissed", async () => {
    browser(vi.fn().mockRejectedValue(new DOMException("no", "NotAllowedError")));
    const calls = security();
    const user = userEvent.setup();
    await screen.findAllByTestId("passkey-row");
    await user.click(within(screen.getByTestId("passkeys")).getByRole("button", { name: "Add a passkey" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Continue" }));
    await user.type(dialog.getByLabelText("Confirm with your password"), "pw");
    await user.click(dialog.getByRole("button", { name: "Create passkey" }));
    await waitFor(() => expect(calls.some((c) => c.url === "/api/me/passkeys/begin")).toBe(true));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Create passkey" })).not.toBeDisabled());
    expect(calls.some((c) => c.url === "/api/me/passkeys" && c.method === "POST")).toBe(false);
    expect(screen.queryByText("Passkey added.")).toBeNull();
  });

  it("cancelling the dialog asks the server for nothing", async () => {
    browser();
    const calls = security();
    const user = userEvent.setup();
    await screen.findAllByTestId("passkey-row");
    await user.click(within(screen.getByTestId("passkeys")).getByRole("button", { name: "Add a passkey" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some((c) => c.url === "/api/me/passkeys/begin")).toBe(false);
  });

  it("renames a passkey in a dialog with PUT", async () => {
    browser();
    const calls = security((c) => (c.method === "PUT" && c.url.startsWith("/api/me/passkeys/") ? { json: {} } : undefined));
    const user = userEvent.setup();
    const [first] = await screen.findAllByTestId("passkey-row");
    const dialog = within(await pick(user, first!, "Rename"));
    const field = dialog.getByLabelText("Name of the passkey");
    expect(field).toHaveValue("Laptop");
    await user.clear(field);
    await user.type(field, "Old laptop");
    await user.click(dialog.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.url === "/api/me/passkeys/p1")).toBe(true));
    expect(calls.find((c) => c.method === "PUT" && c.url === "/api/me/passkeys/p1")?.body).toEqual({ name: "Old laptop" });
  });

  it("deletes a passkey: the dialog confirms first, the password is asked only after that", async () => {
    browser();
    const calls = security((c) => (c.method === "DELETE" ? { json: {} } : undefined));
    const user = userEvent.setup();
    const [first] = await screen.findAllByTestId("passkey-row");
    const dialog = within(await pick(user, first!, "Delete"));
    expect(dialog.getByText("Delete “Laptop”? You will no longer be able to sign in with it.")).toBeInTheDocument();
    expect(dialog.queryByLabelText("Confirm with your password")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false); // confirmed, but not sent without the password
    expect(dialog.getByText("Enter your password to delete “Laptop”.")).toBeInTheDocument();
    await user.type(dialog.getByLabelText("Confirm with your password"), "pw");
    list = [rows[1]!];
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Passkey removed.")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "DELETE")).toMatchObject({ url: "/api/me/passkeys/p1", body: { password: "pw" } });
    expect(await screen.findAllByTestId("passkey-row")).toHaveLength(1);
  });

  it("says so in a browser that cannot create passkeys", async () => {
    security();
    expect(await screen.findByText("This browser cannot create passkeys.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a passkey" })).toBeNull();
  });
});

describe("security: sessions", () => {
  const sessions = [
    { id: "s1", ip: "10.0.0.1", browser: "Chrome", os: "macOS", device: "desktop", amr: ["pwd"], createdAt: "1792000000", lastSeenAt: String(Math.floor(Date.now() / 1000) - 300), current: true },
    { id: "s2", ip: "10.0.0.2", browser: "Safari", os: "iOS", device: "mobile", amr: ["pwd", "swk", "mfa"], createdAt: "1792000100" },
  ];
  const security = (list = sessions) => renderApp([], "/security", (c) => (c.url === "/api/me/sessions" && c.method === "GET" ? { json: { sessions: list } } : undefined));

  it("lists the sessions and marks this device", async () => {
    security();
    const rows = await screen.findAllByTestId("session-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("Chrome on macOS")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("This device")).toBeInTheDocument();
    expect(rows[0]!).toHaveTextContent("last active 5 minutes ago");
    expect(within(rows[1]!).getByText("Safari on iOS")).toBeInTheDocument();
    expect(within(rows[1]!).queryByText("This device")).toBeNull();
  });

  it("signs out another session after a confirmation", async () => {
    const calls = security();
    const rows = await screen.findAllByTestId("session-row");
    await userEvent.click(within(rows[1]!).getByRole("button", { name: "Actions for Safari on iOS" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out this session" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await userEvent.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: "DELETE", url: "/api/me/sessions/s2" })));
    expect(await screen.findByText("Session signed out.")).toBeInTheDocument();
  });

  it("warns before ending the current session", async () => {
    const calls = security();
    const rows = await screen.findAllByTestId("session-row");
    await userEvent.click(within(rows[0]!).getByRole("button", { name: "Actions for Chrome on macOS" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out this session" }));
    expect(await screen.findByText(/signed out immediately/)).toBeInTheDocument();
    await userEvent.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: "DELETE", url: "/api/me/sessions/s1" })));
  });

  it("signs out of all the other sessions", async () => {
    const calls = security();
    await userEvent.click(await screen.findByRole("button", { name: "Sign out of all other sessions" }));
    await userEvent.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(calls).toContainEqual(expect.objectContaining({ method: "POST", url: "/api/me/sessions/revoke-others" })));
  });

  it("has no 'all others' button when this is the only session", async () => {
    security([sessions[0]!]);
    await screen.findAllByTestId("session-row");
    expect(screen.queryByRole("button", { name: "Sign out of all other sessions" })).toBeNull();
  });
});

describe("notifications", () => {
  const list = {
    items: [{ id: "n1", title: "Two-step verification turned on", body: "", link: "", severity: "SEVERITY_WARNING", read: false, createdAt: "1700000000" }],
    unread: 1,
  };

  it("shows no bell when the gateway does not list the route", async () => {
    const calls = renderApp([]);
    await screen.findByRole("heading", { name: "Hello, Ann" });
    expect(screen.queryByTestId("notifications")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/notifications"))).toBe(false);
  });

  it("shows the bell with the unread count and marks an item read when it is opened", async () => {
    const calls = renderApp([], "/", (c) => (c.url.startsWith("/api/notifications?") ? { json: list } : c.url === "/api/notifications/read" ? { json: { unread: 0 } } : undefined), {
      allowed: ["GET /api/notifications"],
    });
    const bell = await screen.findByRole("button", { name: "1 unread notification" });
    await waitFor(() => expect(screen.getByTestId("notifications-badge")).toHaveTextContent("1"));
    await userEvent.click(bell);
    expect(await screen.findByText("Two-step verification turned on")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("notifications-read-all"));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/notifications/read" && c.body?.all === true)).toBe(true));
    await waitFor(() => expect(screen.queryByTestId("notifications-badge")).toBeNull());
  });
});

describe("notification settings", () => {
  const prefs = {
    categories: [
      { category: "admin", mandatory: false, channels: ["email", "in_app"], disabledChannels: ["email"] },
      { category: "security", mandatory: true, channels: ["email", "in_app"] },
    ],
    quietHours: { enabled: false },
    telegram: { available: true, linked: false },
  };
  const allowed = ["GET /api/notifications/preferences", "registrations.approve"];

  it("is in the menu only when the gateway lists the route", async () => {
    renderApp([]);
    await screen.findByRole("heading", { name: "Hello, Ann" });
    expect(screen.queryByRole("link", { name: "Notifications" })).toBeNull();
  });

  it("shows the choices, keeps security on, and stores a switch at once", async () => {
    const calls = renderApp([], "/notifications", (c) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: prefs } : undefined), { allowed });
    const admin = await screen.findByTestId("category-admin");
    const sec = screen.getByTestId("category-security");
    const [adminEmail, adminBell] = within(admin).getAllByRole("switch");
    expect(adminEmail).not.toBeChecked(); // turned off before
    expect(adminBell).toBeChecked();
    for (const s of within(sec).getAllByRole("switch")) {
      expect(s).toBeChecked();
      expect(s).toBeDisabled(); // a mandatory category cannot be turned off
    }
    await userEvent.click(adminBell!); // the bell off, e-mail stays off
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1); // one call per channel toggle; only the quiet hours card has a Save
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.url).toBe("/api/notifications/preferences");
    expect(put.body).toEqual({ categories: [{ category: "admin", disabledChannels: expect.arrayContaining(["email", "in_app"]) }], quietHours: { enabled: false } });
  });

  it("lists the Administration settings only to the users who approve registrations", async () => {
    const answer = (c: Call) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: prefs } : undefined);
    renderApp([], "/notifications", answer, { allowed });
    expect(await screen.findByTestId("category-admin")).toBeInTheDocument();
  });

  it("does not list the Administration settings to a user who cannot approve registrations", async () => {
    renderApp([], "/notifications", (c) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: prefs } : undefined), { allowed: ["GET /api/notifications/preferences"] });
    expect(await screen.findByTestId("category-security")).toBeInTheDocument();
    expect(screen.queryByTestId("category-admin")).toBeNull();
  });

  it("puts a switch back and shows the error when the save fails", async () => {
    renderApp(
      [],
      "/notifications",
      (c) => {
        if (c.url !== "/api/notifications/preferences") return undefined;
        return c.method === "PUT" ? { status: 500, json: { message: "down" } } : { json: prefs };
      },
      { allowed },
    );
    const admin = await screen.findByTestId("category-admin");
    await userEvent.click(within(admin).getAllByRole("switch")[1]!);
    await waitFor(() => expect(within(admin).getByRole("alert")).toBeInTheDocument());
    expect(within(admin).getAllByRole("switch")[1]).toBeChecked();
  });

  it("stores the quiet hours only when Save is pressed, and says so", async () => {
    const calls = renderApp([], "/notifications", (c) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: prefs } : undefined), { allowed });
    await userEvent.click(await screen.findByRole("switch", { name: "Hold messages during quiet hours" }));
    await userEvent.click(await screen.findByRole("button", { name: "From" }));
    const dialog = await screen.findByRole("dialog", { name: "Select time" });
    await userEvent.click(within(within(dialog).getByRole("listbox", { name: "Hour" })).getByRole("option", { name: "23" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    // nothing is sent before Save
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PUT")!.body?.quietHours).toMatchObject({ enabled: true, from: "23:00", to: "07:00" });
    expect(await screen.findByText("Notification settings saved.")).toBeInTheDocument();
  });

  it("shows the error when saving the quiet hours fails", async () => {
    renderApp(
      [],
      "/notifications",
      (c) => {
        if (c.url !== "/api/notifications/preferences") return undefined;
        return c.method === "PUT" ? { status: 500, json: { message: "down" } } : { json: prefs };
      },
      { allowed },
    );
    await userEvent.click(await screen.findByRole("switch", { name: "Hold messages during quiet hours" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
  });

  it("starts the Telegram link and shows the link and the code", async () => {
    renderApp(
      [],
      "/notifications",
      (c) =>
        c.url === "/api/notifications/preferences" && c.method === "GET"
          ? { json: prefs }
          : c.url === "/api/notifications/telegram-binding" && c.method === "POST"
            ? { json: { code: "ABCDE23456", link: "https://t.me/MyBot?start=ABCDE23456", expiresAt: String(Math.floor(Date.now() / 1000) + 900) } }
            : undefined,
      { allowed },
    );
    expect(await screen.findByTestId("telegram-state")).toHaveTextContent("Not linked");
    await userEvent.click(screen.getByRole("button", { name: "Link Telegram" }));
    const box = await screen.findByTestId("telegram-binding");
    expect(within(box).getByRole("link", { name: "Open Telegram" })).toHaveAttribute("href", "https://t.me/MyBot?start=ABCDE23456");
    expect(box).toHaveTextContent("/start ABCDE23456");
  });

  it("unlinks a linked Telegram chat", async () => {
    const calls = renderApp([], "/notifications", (c) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: { ...prefs, telegram: { available: true, linked: true } } } : undefined), { allowed });
    expect(await screen.findByTestId("telegram-state")).toHaveTextContent("Linked");
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/notifications/telegram-binding")).toBe(true));
  });
});

describe("browser notifications (Web Push)", () => {
  const prefs = (push: object) => ({ categories: [], quietHours: { enabled: false }, telegram: { available: false }, push });
  const ENDPOINT = "https://push.example.com/abc";

  function stubBrowser(subscribed: boolean, permission: "default" | "denied" = "default") {
    const sub = { endpoint: ENDPOINT, toJSON: () => ({ keys: { p256dh: "P", auth: "A" } }), unsubscribe: vi.fn(async () => true) };
    let current: typeof sub | null = subscribed ? sub : null;
    const pushManager = {
      getSubscription: async () => current,
      subscribe: vi.fn(async () => {
        current = sub;
        return sub;
      }),
    };
    const reg = { pushManager };
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("Notification", { permission, requestPermission: vi.fn(async () => (permission === "denied" ? "denied" : "granted")) });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: vi.fn(async () => reg), ready: Promise.resolve(reg), getRegistration: async () => reg },
    });
    return { sub, pushManager };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    // @ts-expect-error removing the stub
    delete navigator.serviceWorker;
  });

  const allowed = ["GET /api/notifications/preferences"];
  const answer = (push: object) => (c: Call) => (c.url === "/api/notifications/preferences" && c.method === "GET" ? { json: prefs(push) } : undefined);

  it("hides the section when courier has no VAPID keys or the browser cannot do Web Push", async () => {
    stubBrowser(false);
    renderApp([], "/notifications", answer({ available: false }), { allowed });
    await screen.findByText("Choose what reaches you and where.");
    expect(screen.queryByTestId("push-state")).toBeNull();
  });

  it("subscribes this browser and tells courier", async () => {
    const { pushManager } = stubBrowser(false);
    const calls = renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [] }), { allowed });
    expect(await screen.findByTestId("push-state")).toHaveTextContent("Off for this device");
    await userEvent.click(screen.getByRole("button", { name: "Turn on for this device" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/notifications/push-subscription")).toBe(true));
    expect(calls.find((c) => c.url === "/api/notifications/push-subscription")!.body).toEqual({ endpoint: ENDPOINT, p256dh: "P", auth: "A", userAgent: navigator.userAgent });
    expect(pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(await screen.findByText("Browser notifications are on for this device.")).toBeInTheDocument();
  });

  it("shows this device as on and turns it off", async () => {
    const { sub } = stubBrowser(true);
    const calls = renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [ENDPOINT, "https://push.example.com/other"] }), { allowed });
    await waitFor(() => expect(screen.getByTestId("push-state")).toHaveTextContent("On for this device"));
    expect(screen.getByTestId("push-state")).toHaveTextContent("2 devices");
    await userEvent.click(screen.getByRole("button", { name: "Turn off for this device" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === `/api/notifications/push-subscription?endpoint=${encodeURIComponent(ENDPOINT)}`)).toBe(true));
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it("turns off every device after a confirmation", async () => {
    const OTHER = "https://push.example.com/other";
    const { sub } = stubBrowser(true);
    const calls = renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [ENDPOINT, OTHER] }), { allowed });
    await waitFor(() => expect(screen.getByTestId("push-state")).toHaveTextContent("On for this device"));
    expect(screen.queryByRole("button", { name: "Turn off for all devices" })).toBeNull(); // it is in the menu, not a button of its own
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Turn off for all devices" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/All 2 devices will stop receiving/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false); // nothing before the answer
    await userEvent.click(within(dialog).getByRole("button", { name: "Turn off for all devices" }));
    await waitFor(() =>
      expect(
        calls
          .filter((c) => c.method === "DELETE")
          .map((c) => c.url)
          .sort(),
      ).toEqual([`/api/notifications/push-subscription?endpoint=${encodeURIComponent(ENDPOINT)}`, `/api/notifications/push-subscription?endpoint=${encodeURIComponent(OTHER)}`].sort()),
    );
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(await screen.findByText("Browser notifications are off for all devices.")).toBeInTheDocument();
  });

  it("does not offer to turn off every device when this is the only one", async () => {
    stubBrowser(true);
    renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [ENDPOINT] }), { allowed });
    await waitFor(() => expect(screen.getByTestId("push-state")).toHaveTextContent("On for this device"));
    expect(screen.queryByRole("button", { name: "More options" })).toBeNull(); // no menu: there is only this device
  });

  it("does not delete anything when the confirmation is cancelled", async () => {
    stubBrowser(true);
    const calls = renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [ENDPOINT, "https://push.example.com/other"] }), { allowed });
    await waitFor(() => expect(screen.getByTestId("push-state")).toHaveTextContent("On for this device"));
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Turn off for all devices" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("says so when the browser blocks notifications", async () => {
    stubBrowser(false, "denied");
    const calls = renderApp([], "/notifications", answer({ available: true, publicKey: "-__-", endpoints: [] }), { allowed });
    expect(await screen.findByText(/The browser blocks notifications for this site/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Turn on for this device" }));
    expect((await screen.findAllByText(/The browser blocks notifications for this site/)).length).toBeGreaterThan(0);
    expect(calls.some((c) => c.url === "/api/notifications/push-subscription")).toBe(false);
  });
});

describe("home order", () => {
  const SETTINGS = "/api/me/settings?app=portal";
  const PERMS = ["dictionary:word:read", "bill:invoice:read"];
  const DICT = "https://dict.example.com/";
  const BILL = "https://bill.example.com/";
  /** An account that stores `stored` for the portal; `fail` makes the GET or PUT fail. */
  const store =
    (stored: Record<string, unknown> | undefined, fail: "get" | "put" | "" = "") =>
    (c: Call): Answer => {
      if (c.url !== SETTINGS) return undefined;
      if (c.method === "GET") return fail === "get" ? { status: 500, json: { message: "boom" } } : { json: { settingsJson: JSON.stringify(stored ?? {}) } };
      return fail === "put" ? { status: 500, json: { message: "boom" } } : {};
    };
  const hrefs = () => screen.getAllByRole("link", { name: /^Open / }).map((a) => a.getAttribute("href"));
  const puts = (calls: Call[]) => calls.filter((c) => c.method === "PUT" && c.url === "/api/me/settings");

  it("applies the saved order, ignoring unknown urls", async () => {
    renderApp(PERMS, "/", store({ order: ["https://gone.example.com/", BILL, DICT] }));
    await waitFor(() => expect(hrefs()).toEqual([BILL, DICT]));
  });

  it("keeps the config order when the saved order cannot be read", async () => {
    renderApp(PERMS, "/", store(undefined, "get"));
    expect(await screen.findByRole("link", { name: "Open Bill" })).toBeInTheDocument();
    expect(hrefs()).toEqual([DICT, BILL]);
  });

  it("has no Customize button on the home, and none on the profile with one card", async () => {
    renderApp(["dictionary:word:read"], "/profile", store({}));
    expect(await screen.findByRole("textbox", { name: /mail/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Customize" })).toBeNull();
  });

  it("opens the customize mode from the profile and leaves it with Done", async () => {
    renderApp(PERMS, "/", store({}));
    expect(await screen.findByRole("link", { name: "Open Bill" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
    await userEvent.click((await screen.findAllByRole("link", { name: "Profile" }))[0]!);
    await userEvent.click(await screen.findByRole("link", { name: "Customize" }));
    expect(await screen.findByRole("button", { name: "Move Dict down" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("button", { name: "Move Dict down" })).toBeNull();
  });

  it("opens the customize mode of the workspace page from the profile", async () => {
    renderApp([...PERMS, "workspace:workspace:read"], "/profile", (c) => (c.url === "/api/workspaces" ? { json: { workspaces: [{ id: "p1", kind: "WORKSPACE_KIND_PERSONAL" }] } } : store({})(c)));
    await userEvent.click(await screen.findByRole("link", { name: "Customize" }));
    expect(await screen.findByRole("button", { name: "Move Dict down" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("moves a card, saves the merged object and announces the position", async () => {
    const calls = renderApp(PERMS, "/?customize=1", store({ other: 1, order: [DICT, BILL] }));
    expect(await screen.findByRole("button", { name: "Move Dict up" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Move Dict down" }));
    expect(hrefs()).toEqual([BILL, DICT]);
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]?.body).toEqual({ app: "portal", settings_json: JSON.stringify({ other: 1, order: [DICT, BILL].reverse() }) });
    expect(screen.getByText("Dict moved to position 2 of 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Move Dict up" }));
    expect(hrefs()).toEqual([DICT, BILL]);
  });

  it("keeps the page working when the save fails", async () => {
    renderApp(PERMS, "/?customize=1", store({}, "put"));
    await userEvent.click(await screen.findByRole("button", { name: "Move Bill up" }));
    expect(hrefs()).toEqual([BILL, DICT]);
  });

  it("hides a card while customizing, saves it with the order, and shows it again", async () => {
    const calls = renderApp(PERMS, "/?customize=1", store({ other: 1, order: [DICT, BILL] }));
    await userEvent.click(await screen.findByRole("button", { name: "Hide Dict" }));
    // the card stays (dimmed, with its switch) while customizing, so it can be shown again
    expect(hrefs()).toEqual([DICT, BILL]);
    expect(screen.getByRole("button", { name: "Show Dict" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Dict is hidden")).toBeInTheDocument();
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]?.body).toEqual({ app: "portal", settings_json: JSON.stringify({ other: 1, order: [DICT, BILL], hidden: [DICT] }) });
    await userEvent.click(screen.getByRole("button", { name: "Show Dict" }));
    await waitFor(() => expect(puts(calls)).toHaveLength(2));
    expect(JSON.parse(String(puts(calls)[1]?.body?.settings_json)).hidden).toEqual([]);
  });

  it("does not show a hidden card outside the customize mode", async () => {
    renderApp(PERMS, "/", store({ hidden: [DICT] }));
    await waitFor(() => expect(hrefs()).toEqual([BILL]));
  });

  it("tells that every card is hidden", async () => {
    renderApp(PERMS, "/", store({ hidden: [DICT, BILL] }));
    expect(await screen.findByTestId("no-apps")).toHaveTextContent("All the cards are hidden");
  });

  it("speaks Vietnamese", async () => {
    renderApp(PERMS, "/", (c) => (c.url === "/api/me" ? { json: { user: { ...account, locale: "vi" } } } : store({})(c)));
    await userEvent.click(await screen.findByRole("link", { name: "Hồ sơ" }));
    await userEvent.click(await screen.findByRole("link", { name: "Tùy chỉnh" }));
    expect(await screen.findByRole("button", { name: "Chuyển Từ điển xuống" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xong" })).toBeInTheDocument();
  });
});

describe("Bill panel", () => {
  const BILLS = JSON.stringify([{ name: "Bill", url: "https://bill.example.com", can: "billing.bills", widget: "bill-summary" }]);
  const PERMS = ["billing:bill:read", "workspace:workspace:read"];
  const WS = "/api/workspaces";
  const OVERVIEW = /^\/api\/billing\/workspaces\/([^/]+)\/overview/;
  const overview = {
    payable: [{ currency: "VND", totalMinor: "900000", paidMinor: "300000", remainingMinor: "600000", overdueMinor: "250000", billCount: "2" }],
    receivable: [],
    upcoming: [
      { id: "b1", name: "Electricity", direction: "payable", currency: "VND", remainingMinor: "600000", dueOn: "2026-12-20" },
      { id: "b2", name: "Water", direction: "payable", currency: "VND", remainingMinor: "100000", dueOn: "2026-12-22" },
    ],
  };
  const answer = (c: Call): Answer =>
    c.url === WS
      ? {
          json: {
            workspaces: [
              { id: "p1", kind: "WORKSPACE_KIND_PERSONAL" },
              { id: "f1", kind: "WORKSPACE_KIND_FAMILY", name: "Home" },
            ],
          },
        }
      : OVERVIEW.test(c.url)
        ? { json: overview }
        : undefined;

  beforeEach(() => {
    window.__env__ = { API_BASE: "https://api.example.com", APPS: BILLS };
  });

  it("shows what is left to pay and to collect, what is overdue and the next bills, linking to them", async () => {
    const calls = renderApp(PERMS, "/", answer);
    expect(await screen.findByTestId("bill-to-pay")).toHaveTextContent("600,000");
    expect(screen.getByTestId("bill-to-collect")).toHaveTextContent("—");
    expect(screen.getByTestId("bill-overdue")).toHaveTextContent("250,000");
    const upcoming = screen.getByTestId("bill-upcoming");
    expect(within(upcoming).getByRole("link", { name: /Electricity/ })).toHaveAttribute("href", "https://bill.example.com/w/p1/bills/b1");
    expect(within(upcoming).getByText("Water")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See all bills" })).toHaveAttribute("href", "https://bill.example.com/w/p1/bills");
    expect(calls.some((c) => c.url.startsWith("/api/billing/workspaces/p1/overview"))).toBe(true);
  });

  it("follows the workspace chosen in the sidebar, with no picker of its own", async () => {
    const calls = renderApp(PERMS, "/", answer);
    await screen.findByTestId("bill-to-pay");
    expect(screen.queryByRole("combobox", { name: "Workspace" })).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await user.click(await screen.findByTestId("workspace-f1"));
    await waitFor(() => expect(calls.some((c) => c.url.startsWith("/api/billing/workspaces/f1/overview"))).toBe(true));
    expect(await screen.findByRole("link", { name: "See all bills" })).toHaveAttribute("href", "https://bill.example.com/w/f1/bills");
  });

  it("keeps the link to the app when the bills fail", async () => {
    renderApp(PERMS, "/", (c) => (OVERVIEW.test(c.url) ? { status: 403, json: { message: "no" } } : answer(c)));
    expect(await screen.findByTestId("bill-unavailable")).toHaveTextContent("The bills could not be loaded.");
    expect(screen.getByRole("link", { name: "Open Bill" })).toBeInTheDocument();
  });

  it("is not shown, nor called, without the permission", async () => {
    const calls = renderApp(["dictionary:word:read"], "/", answer);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(screen.queryByTestId("bill-panel")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/billing"))).toBe(false);
  });
});

describe("Electricity panel", () => {
  const EVNS = JSON.stringify([{ name: "Electricity", url: "https://evn.example.com", can: "integration.use", widget: "evn-summary" }]);
  const PERMS = ["integration:connection:use", "workspace:workspace:read"];
  const WS = "/api/workspaces";
  const today = todayIn("Asia/Ho_Chi_Minh");
  const reading = (periodStart: string, quantity: number, meterId = "m1") => ({ id: `${meterId}${periodStart}`, kind: "usage", payloadJson: JSON.stringify({ meterId, granularity: "day", periodStart, quantity }) });
  const RECORDS = /^\/api\/integration\/workspaces\/([^/]+)\/connections\/([^/]+)\/records/;
  const answer =
    (records: unknown[], connections: unknown[] = [{ id: "c1", providerId: "evn" }]) =>
    (c: Call): Answer =>
      c.url === WS
        ? { json: { workspaces: [{ id: "p1", kind: "WORKSPACE_KIND_PERSONAL" }] } }
        : c.url === "/api/integration/workspaces/p1/connections"
          ? { json: { connections } }
          : c.url === "/api/integration/providers"
            ? {
                json: {
                  providers: [
                    { id: "evn", kinds: ["usage", "invoice"], category: "electricity" },
                    { id: "other", kinds: ["invoice"] },
                    { id: "water", kinds: ["usage", "invoice"], category: "water" },
                  ],
                },
              }
            : RECORDS.test(c.url)
              ? { json: { records } }
              : undefined;

  beforeEach(() => {
    window.__env__ = { API_BASE: "https://api.example.com", APPS: EVNS };
  });

  it("shows each electricity account with its name, the first three, and counts the others", async () => {
    const connections = ["c1", "c2", "c3", "c4"].map((id, i) => ({ id, providerId: "evn", label: `Home ${i + 1}` }));
    const calls = renderApp(PERMS, "/", answer([reading(today, 3)], [...connections, { id: "w", providerId: "water" }]));
    expect(await screen.findByTestId("evn-today-2")).toHaveTextContent("3 kWh");
    expect(screen.getByText("Home 1")).toBeInTheDocument();
    expect(screen.getByText("Home 3")).toBeInTheDocument();
    expect(screen.queryByText("Home 4")).toBeNull();
    expect(screen.getByTestId("evn-more")).toHaveTextContent("+1 more accounts");
    expect(screen.getByTestId("evn-more")).toHaveAttribute("href", "https://evn.example.com/?workspace=p1");
    expect(calls.filter((c) => RECORDS.test(c.url))).toHaveLength(3);
  });

  it("does not name the account when there is only one", async () => {
    renderApp(PERMS, "/", answer([reading(today, 3)], [{ id: "c1", providerId: "evn", label: "Home 1" }]));
    expect(await screen.findByTestId("evn-today")).toHaveTextContent("3 kWh");
    expect(screen.queryByText("Home 1")).toBeNull();
    expect(screen.queryByTestId("evn-more")).toBeNull();
  });

  it("shows today, yesterday and the month so far, adding the meters, and reads only the usage of two months", async () => {
    const yesterday = addDays(today, -1);
    const calls = renderApp(PERMS, "/", answer([reading(today, 3), reading(yesterday, 4), reading(yesterday, 1.5, "m2")]));
    expect(await screen.findByTestId("evn-today")).toHaveTextContent("3 kWh");
    expect(screen.getByTestId("evn-yesterday")).toHaveTextContent("5.5 kWh");
    expect(screen.getByTestId("evn-month")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Electricity" })).toHaveAttribute("href", "https://evn.example.com/?workspace=p1");
    const read = calls.find((c) => RECORDS.test(c.url))!;
    expect(read.url).toContain("kind=usage");
    expect(read.url).toContain("granularity=day");
    expect(read.url).toContain(`to=${today}`);
  });

  it("shows a dash for a day without reading", async () => {
    renderApp(PERMS, "/", answer([reading(addDays(today, -1), 4)]));
    expect(await screen.findByTestId("evn-today")).toHaveTextContent("—");
  });

  it("says so when the workspace has no electricity account (an account of a provider without usage does not count)", async () => {
    const calls = renderApp(PERMS, "/", answer([], [{ id: "c9", providerId: "other" }]));
    expect(await screen.findByTestId("evn-none")).toBeInTheDocument();
    expect(calls.some((c) => RECORDS.test(c.url))).toBe(false);
  });

  it("keeps the link to the app when the usage cannot be read", async () => {
    renderApp(PERMS, "/", (c) => (RECORDS.test(c.url) ? { status: 500, json: { message: "boom" } } : answer([])(c)));
    expect(await screen.findByTestId("evn-unavailable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Electricity" })).toBeInTheDocument();
  });

  it("is not shown, nor called, without the permission", async () => {
    const calls = renderApp(["workspace:workspace:read"], "/", answer([]));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(screen.queryByTestId("evn-panel")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/integration"))).toBe(false);
  });
});

describe("workspace", () => {
  const WS = "/api/workspaces";
  const PERMS = ["workspace:workspace:read"];
  const list = {
    workspaces: [
      { id: "p1", kind: "WORKSPACE_KIND_PERSONAL", role: "WORKSPACE_ROLE_OWNER", memberCount: 1 },
      { id: "f1", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_OWNER", memberCount: 2 },
    ],
  };
  const answer = (c: Call): Answer => (c.url === WS ? { json: list } : c.url === "/api/workspaces/f1/members" ? { json: { members: [{ userId: "u1", email: "ann@example.com", role: "WORKSPACE_ROLE_OWNER" }] } } : undefined);

  it("opens the workspace used last, or the personal one, from /", async () => {
    renderApp(PERMS, "/", answer);
    expect(await screen.findByRole("heading", { name: "Hello, Ann" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", "/w/p1/workspace");
  });

  it("shows the page of the workspace of the URL, with its members", async () => {
    renderApp(PERMS, "/w/f1/workspace", answer);
    expect(await screen.findByRole("heading", { name: "Home" })).toBeInTheDocument();
    expect(await screen.findByText("ann@example.com")).toBeInTheDocument();
    for (const home of screen.getAllByRole("link", { name: "Home" })) expect(home).toHaveAttribute("href", "/w/f1");
  });

  it("says so when the workspace is not the user's", async () => {
    renderApp(PERMS, "/w/other", answer);
    expect(await screen.findByText(/This workspace is not available/)).toBeInTheDocument();
  });

  it("keeps the page when the workspace is chosen outside a workspace, and only remembers it", async () => {
    renderApp(PERMS, "/profile", answer);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Switch workspace: Personal/ }));
    await user.click(await screen.findByTestId("workspace-f1"));
    expect(localStorage.getItem("workspace:last:u1")).toBe("f1");
    expect(await screen.findByRole("button", { name: /Switch workspace: Home/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument(); // still the profile
    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("href", "/w/f1/workspace");
  });

  it("has no workspace menu for a user the gateway does not let use workspaces", async () => {
    renderApp([], "/");
    await screen.findByRole("heading", { name: "Hello, Ann" });
    expect(screen.queryByRole("link", { name: "Workspace" })).toBeNull();
    expect(screen.queryByTestId("workspace-switcher")).toBeNull();
  });
});
