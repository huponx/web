import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { allowedOf } from "./test-rules";

interface Call {
  method: string;
  url: string;
  body?: Record<string, unknown>;
}

function renderApp(perms: string[], route: string, answer: (c: Call) => unknown = () => ({})) {
  const calls: Call[] = [];
  const me: Me = { sub: "ann", roles: ["admin"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = String(url);
      if (u.endsWith("/auth/me")) return new Response(JSON.stringify(me), { status: 200 });
      if (u.endsWith("/api/ui-style")) return new Response(JSON.stringify({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } }), { status: 200 });
      // The names of the actions come from the audit service (they are not defined in the app).
      if (u.endsWith("/api/audit/actions")) return new Response(JSON.stringify({ actions: [{ action: "billing.payment_voided", names: { en: "Payment voided", vi: "Đã hủy thanh toán" } }] }), { status: 200 });
      const call: Call = { method: init?.method ?? "GET", url: u.replace("https://api.example.com", ""), body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined };
      calls.push(call);
      return new Response(JSON.stringify(answer(call)), { status: 200 });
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

const EVENTS = {
  events: [
    {
      id: "e1",
      occurredAt: "2026-01-02T03:04:05Z",
      service: "billing",
      category: "billing",
      action: "billing.payment_voided",
      severity: "SEVERITY_CRITICAL",
      result: "RESULT_SUCCESS",
      actor: { type: "ACTOR_TYPE_USER", id: "ann" },
      target: { type: "payment", id: "p1" },
    },
  ],
};
const RETENTION = { retentionDays: 365, categories: [{ category: "auth", retentionDays: 90 }], workspaces: [], minDays: 7, maxDays: 3650, allowForever: false };
const ALL = ["audit:event:read", "audit:retention:manage", "audit:event:export", "audit:alert:manage", "audit:integrity:verify"];

describe("audit menu", () => {
  it("is hidden without a permission and shown with one", async () => {
    renderApp([], "/");
    await screen.findByTestId("user-menu");
    expect(screen.queryByTestId("nav-audit")).toBeNull();
  });
  it("is shown for the retention permission alone", async () => {
    renderApp(["audit:retention:manage"], "/");
    expect(await screen.findByTestId("nav-audit")).toBeInTheDocument();
  });
});

describe("audit events", () => {
  it("lists events and searches with the filter in the body", async () => {
    const calls = renderApp(ALL, "/audit", (c) => (c.url === "/api/audit/events/search" ? EVENTS : {}));
    expect(await screen.findByText("Payment voided")).toBeInTheDocument();
    expect(screen.getByText("payment:p1")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Category"), "billing");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(calls.filter((c) => c.url === "/api/audit/events/search").at(-1)?.body).toMatchObject({ filter: { category: "billing" } }));
  });

  it("shows one event in a dialog with its details", async () => {
    renderApp(ALL, "/audit", (c) => (c.url === "/api/audit/events/search" ? { events: [{ ...EVENTS.events[0], ip: "10.0.0.7", metadata: { amount: 10 } }] } : {}));
    await screen.findByText("Payment voided");
    await userEvent.click(screen.getByRole("button", { name: "Details" }));
    const dialog = await screen.findByRole("dialog", { name: "Event details" });
    expect(dialog).toHaveTextContent("10.0.0.7");
    expect(dialog).toHaveTextContent('"amount": 10');
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("has date and time pickers for the period, not browser inputs", async () => {
    renderApp(ALL, "/audit", (c) => (c.url === "/api/audit/events/search" ? EVENTS : {}));
    await screen.findByText("Payment voided");
    expect(screen.getByRole("button", { name: "From" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "To" })).toBeInTheDocument();
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull();
  });

  it("queues an export of the filtered events", async () => {
    const calls = renderApp(ALL, "/audit", (c) => (c.url === "/api/audit/events/search" ? EVENTS : { export: { id: "x1" } }));
    await screen.findByText("Payment voided");
    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
    await waitFor(() => expect(calls.some((c) => c.url === "/api/audit/exports" && c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.url === "/api/audit/exports")?.body).toMatchObject({ scope: "EXPORT_SCOPE_ADMIN", format: "EXPORT_FORMAT_PDF" });
  });
});

describe("audit retention", () => {
  it("saves the global retention and refuses a value out of range", async () => {
    const calls = renderApp(ALL, "/audit", (c) => (c.url === "/api/audit/retention" && c.method === "GET" ? RETENTION : c.url === "/api/audit/events/search" ? EVENTS : {}));
    await userEvent.click(await screen.findByRole("tab", { name: "Retention" }));
    const days = await screen.findByLabelText("Days", { selector: "input" });
    await userEvent.clear(days);
    await userEvent.type(days, "1");
    expect(screen.getAllByText(/Enter a whole number from 7 to 3650/).length).toBeGreaterThan(0);
    await userEvent.clear(days);
    await userEvent.type(days, "180");
    await userEvent.click(screen.getAllByRole("button", { name: "Save" })[0] as HTMLElement);
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.url === "/api/audit/retention")).toBe(true));
    expect(calls.find((c) => c.method === "PUT" && c.url === "/api/audit/retention")?.body).toEqual({ retentionDays: 180 });
  });
});
