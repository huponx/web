import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { render, screen, waitFor, within } from "@testing-library/react";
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

const COUNTRIES = {
  countries: [
    { country: "VN", name: "Vietnam", weekendDays: 65 },
    { country: "US", name: "United States", weekendDays: 65 },
  ],
};
const DAYS = {
  days: [
    { country: "VN", day: "2026-01-01", kind: "DAY_KIND_HOLIDAY", name: "New Year" },
    { country: "VN", day: "2026-05-09", kind: "DAY_KIND_WORKDAY", name: "Make-up" },
  ],
};

function answer(c: Call): unknown {
  if (c.url === "/api/calendar/countries") return COUNTRIES;
  if (c.url.includes("/days?")) return DAYS;
  if (c.url.endsWith("/coverage")) return { years: [2026] };
  if (c.url.endsWith("/import")) return { imported: 2 };
  return {};
}

const WRITE = ["calendar:day:read", "calendar:day:write", "calendar:country:write"];

describe("calendar page", () => {
  // the page opens on the year of today and the pickers on its month: January 2026 (only Date is faked)
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-10T12:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("is in the menu and lists the days of the country", async () => {
    renderApp(WRITE, "/calendar", answer);
    expect(await screen.findByText("New Year")).toBeTruthy();
    expect(screen.getByText("Make-up")).toBeTruthy();
    expect(screen.getByTestId("nav-calendar")).toBeTruthy();
  });

  it("reads the days of the selected year of VN", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    expect(calls.some((c) => c.method === "GET" && c.url.startsWith("/api/calendar/countries/VN/days?from=") && c.url.includes("-01-01&to=") && c.url.endsWith("-12-31"))).toBe(true);
  });

  it("adds a day, sends the kind by its enum name and reloads", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    await userEvent.click(screen.getByRole("button", { name: "Add a day" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Date" }));
    await userEvent.click(await screen.findByRole("button", { name: /January 12, 2026/ }));
    await userEvent.type(within(dialog).getByLabelText("Name"), "National Day");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/calendar/countries/VN/days/2026-01-12")?.body).toEqual({ kind: "DAY_KIND_HOLIDAY", name: "National Day" }));
  });

  it("imports lines and tells how many days were imported", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox"), "2026-09-02,National Day");
    await userEvent.click(within(dialog).getByRole("button", { name: "Import" }));
    await waitFor(() => expect(calls.find((c) => c.url === "/api/calendar/countries/VN/import")?.body).toEqual({ days: [{ day: "2026-09-02", kind: "DAY_KIND_HOLIDAY", name: "National Day" }] }));
    expect((await screen.findByTestId("calendar-notice")).textContent).toBe("Imported 2 days");
  });

  it("adds a holiday of several days with one import", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    await userEvent.click(screen.getByRole("button", { name: "Add a day" }));
    const dialog = await screen.findByRole("dialog");
    for (const [label, d] of [
      ["Date", /January 12, 2026/],
      ["Until (optional)", /January 13, 2026/],
    ] as const) {
      await userEvent.click(within(dialog).getByRole("button", { name: label }));
      await userEvent.click(await screen.findByRole("button", { name: d }));
    }
    await userEvent.type(within(dialog).getByLabelText("Name"), "Tet");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(calls.find((c) => c.url === "/api/calendar/countries/VN/import")?.body).toEqual({
        days: [
          { day: "2026-01-12", kind: "DAY_KIND_HOLIDAY", name: "Tet" },
          { day: "2026-01-13", kind: "DAY_KIND_HOLIDAY", name: "Tet" },
        ],
      }),
    );
  });

  it("adds a country from the list of the countries without a calendar", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    await userEvent.click(screen.getByRole("button", { name: "Add a country" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox"));
    expect(screen.queryByRole("option", { name: /Vietnam/ })).toBeNull(); // it has a calendar already
    await userEvent.click(await screen.findByRole("option", { name: "Thailand (TH)" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/calendar/countries/TH")?.body).toEqual({ name: "Thailand", weekendDays: 65 }));
  });

  it("deletes a day", async () => {
    const calls = renderApp(WRITE, "/calendar", answer);
    await screen.findByText("New Year");
    await userEvent.click(screen.getByRole("button", { name: "Delete 2026-01-01" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/calendar/countries/VN/days/2026-01-01")).toBe(true));
  });

  it("is not in the menu and cannot be opened without the write permission", async () => {
    renderApp(["calendar:day:read"], "/calendar", answer);
    await waitFor(() => expect(screen.queryByTestId("nav-calendar")).toBeNull());
    expect(screen.queryByText("New Year")).toBeNull();
  });
});
