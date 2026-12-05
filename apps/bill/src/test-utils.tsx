import { AuthProvider, createClient, RequireAuth } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import type { Account, Category } from "@huponx/finance-client";
import { StyleProvider, ThemeProvider, ToastProvider, UiMessagesProvider } from "@huponx/ui-kit";
import type { Member, Workspace } from "@huponx/workspace-client";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import { useTranslation } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Bill, BillApi, Payment, Template } from "./billApi";
import { BillProvider } from "./context";
import i18n from "./i18n";
import { uiMessages } from "./messages";
import { allowedOf } from "./test-rules";

export const WRITE = ["workspace:workspace:read", "billing:bill:read", "billing:bill:write", "billing:template:write"];
export const READ = ["workspace:workspace:read", "billing:bill:read"];

export const mkBill = (over: Partial<Bill> = {}): Bill => ({
  id: "b1",
  templateId: "",
  periodOn: "",
  direction: "payable",
  name: "Electricity",
  note: "",
  financeCategoryId: "c1",
  counterparty: "EVN",
  visibility: "shared",
  ownerId: "ann",
  assigneeId: "ann",
  currency: "VND",
  expected: 1_000_000,
  amount: 1_000_000,
  paid: 0,
  remaining: 1_000_000,
  issuedOn: "2026-11-01",
  dueOn: "2026-12-20",
  lastPaidOn: "",
  source: "manual",
  sourceLabel: "",
  defaultAccountId: "",
  lifecycle: "active",
  status: "upcoming",
  waived: false,
  discount: 0,
  needsAttention: 0,
  version: "1",
  createdAt: "2026-11-01T00:00:00Z",
  cancelReason: "",
  canWrite: true,
  items: [],
  itemCount: 0,
  ...over,
});

export const mkPayment = (over: Partial<Payment> = {}): Payment => ({
  id: "p1",
  billId: "b1",
  amount: 600_000,
  paidOn: "2026-12-01",
  method: "cash",
  reference: "",
  accountId: "a1",
  financeTransactionId: "t1",
  state: "valid",
  voidReason: "",
  reviewReason: "",
  operationId: "o1",
  createdBy: "ann",
  createdAt: "2026-12-01T10:00:00Z",
  discount: 0,
  ...over,
});

export const mkTemplate = (over: Partial<Template> = {}): Template => ({
  id: "tp1",
  direction: "payable",
  name: "Internet",
  note: "",
  financeCategoryId: "",
  counterparty: "FPT",
  visibility: "shared",
  ownerId: "ann",
  assigneeId: "ann",
  defaultAccountId: "",
  currency: "VND",
  amount: 250_000,
  recurrence: { unit: "month", every: 1, dayOfWeek: 0, dayOfMonth: 15, month: 0, anchorOn: "2026-12-15" },
  startOn: "2026-11-15",
  endOn: "",
  status: "active",
  generatedThrough: "2027-01-15",
  resumeFrom: "",
  version: "1",
  canWrite: true,
  items: [],
  ...over,
});

const account = (over: Partial<Account> = {}): Account => ({
  id: "a1",
  name: "Wallet",
  type: "cash",
  liability: false,
  currency: "VND",
  balance: 5_000_000,
  opening: 0,
  creditLimit: 0,
  visibility: "shared",
  includeInOverview: true,
  ownerUserId: "ann",
  archived: false,
  canWrite: true,
  canManage: true,
  version: "1",
  allocated: 0,
  available: 5_000_000,
  paymentDueDay: 0,
  paymentDueNextBusinessDay: false,
  statementDay: 0,
  statementOffsetDays: 0,
  ...over,
});

const category = (id: string, name: string, kind: Category["kind"] = "expense", over: Partial<Category> = {}): Category => ({
  id,
  kind,
  name,
  defaultName: name,
  systemKey: "",
  names: {},
  systemNames: {},
  protected: false,
  icon: "",
  colour: "",
  archived: false,
  version: "1",
  ...over,
});

/** A fake `billApi`: every call answers with something plain; a test replaces the calls it cares about. */
export function fakeApi(over: Partial<Record<keyof BillApi, unknown>> = {}): BillApi & { [K in keyof BillApi]: ReturnType<typeof vi.fn> } {
  const page = { items: [], next: "" };
  const base = {
    accounts: async () => [account()],
    categories: async () => [category("c1", "Electricity"), category("c2", "Rent"), category("c3", "Salary", "income"), category("c4", "Bank fee", "expense", { protected: true })],
    settings: async () => ({ timezone: "Asia/Ho_Chi_Minh", notifications: { due: true, assignment: true, review: true } }),
    updateSettings: async (change: { timezone?: string }) => ({ timezone: change.timezone ?? "Asia/Ho_Chi_Minh", notifications: { due: true, assignment: true, review: true } }),
    bills: async () => page,
    bill: async () => ({ bill: mkBill(), payments: [], adjustments: [], operations: [] }),
    createBill: async () => mkBill(),
    updateBill: async () => mkBill(),
    updateBillItems: async () => mkBill(),
    skipBill: async () => mkBill(),
    cancelBill: async () => mkBill(),
    recordPayment: async () => ({ operation: { id: "o1", status: "COMPLETED" }, payment: mkPayment(), bill: mkBill(), replayed: false }),
    voidPayment: async () => ({ payment: mkPayment({ state: "voided" }), bill: mkBill() }),
    resolvePayment: async () => ({ payment: mkPayment(), bill: mkBill() }),
    operations: async () => [],
    reviews: async () => [],
    adjustBill: async () => ({ bill: mkBill(), adjustment: {} }),
    reverseAdjustment: async () => ({ bill: mkBill(), adjustment: {} }),
    templates: async () => [],
    template: async () => mkTemplate(),
    createTemplate: async () => mkTemplate(),
    updateTemplate: async () => ({ template: mkTemplate(), reprice: [], cancelledFuture: 0 }),
    pauseTemplate: async () => mkTemplate({ status: "paused" }),
    resumeTemplate: async () => mkTemplate(),
    endTemplate: async () => mkTemplate({ status: "ended" }),
    overview: async () => ({ month: "2026-12", payable: [], receivable: [], upcoming: [], needsAttention: 0, today: "2026-12-02" }),
    activity: async () => [],
    report: async () => ({ month: "2026-12", payable: [], receivable: [], byCategory: [], byKind: [], trend: [], byMember: [], discounts: [] }),
  };
  const api: Record<string, unknown> = {};
  for (const [k, v] of Object.entries({ ...base, ...over })) api[k] = vi.fn(v as (...a: unknown[]) => unknown);
  return api as never;
}

export const member = (userId: string, displayName: string): Member => ({ userId, email: `${userId}@example.com`, displayName, role: "member" });

function Messages({ children }: { children: ReactElement }) {
  const { t } = useTranslation();
  return (
    <UiMessagesProvider value={uiMessages(t, i18n)}>
      <ToastProvider labels={{ undo: "Undo", undoFailed: "Undo failed" }}>{children}</ToastProvider>
    </UiMessagesProvider>
  );
}

export interface RenderOptions {
  api?: ReturnType<typeof fakeApi>;
  perms?: string[];
  lang?: string;
  /** The URL, under /w/w1. */
  url?: string;
  /** The route pattern of the page under /w/:workspaceId/. */
  path?: string;
  family?: boolean;
  /** The role of the user in the workspace (default owner). */
  role?: Workspace["role"];
  members?: Member[];
}

/** A page of the app inside what it needs: the session, the workspace `w1`, the provider with a fake API, the router. */
export function renderPage(page: ReactElement, o: RenderOptions = {}) {
  const perms = o.perms ?? WRITE;
  const api = o.api ?? fakeApi();
  const me: Me = { sub: "ann", roles: ["user"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url) => {
      const u = String(url);
      if (u.endsWith("/auth/me")) return new Response(JSON.stringify(me), { status: 200 });
      if (u.endsWith("/api/ui-style")) return new Response(JSON.stringify({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } }), { status: 200 });
      if (u.endsWith("/api/me")) return new Response(JSON.stringify({ user: { name: "Ann", locale: o.lang ?? "en", theme: "light" } }), { status: 200 });
      return new Response("{}", { status: 200 });
    },
    navigate: () => undefined,
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  });
  const workspace: Workspace = { id: "w1", kind: o.family ? "family" : "personal", name: o.family ? "Home" : "", role: o.role ?? "owner", memberCount: o.family ? 2 : 1 };
  const members = o.members ?? (o.family ? [member("ann", "Ann"), member("bob", "Bob")] : []);
  const result = render(
    <ThemeProvider>
      <StyleProvider>
        <AuthProvider client={client}>
          <MemoryRouter initialEntries={[`/w/w1/${o.url ?? ""}`]}>
            <RequireAuth loading={<p>loading</p>} signingOut={<p>out</p>} error={() => <p>auth error</p>}>
              <Messages>
                <Routes>
                  <Route
                    path="/w/:workspaceId/*"
                    element={
                      <BillProvider workspace={workspace} api={api} members={members}>
                        <Routes>
                          <Route path={o.path ?? "*"} element={page} />
                        </Routes>
                      </BillProvider>
                    }
                  />
                </Routes>
              </Messages>
            </RequireAuth>
          </MemoryRouter>
        </AuthProvider>
      </StyleProvider>
    </ThemeProvider>,
  );
  return { ...result, api };
}

/** An error as the gateway sends it (`ApiError` of auth-client): code, stable reason, params and the English message. */
export function apiError(reason: string, message: string, code = "failed_precondition", params: Record<string, string> = {}): Error {
  return Object.assign(new Error(message), { code, reason, params, status: 400 });
}
