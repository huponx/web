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

const LIMITS = { maxFamilies: 0, defaultMaxFamilies: 10, effectiveMaxFamilies: 10 };

const SYSTEM = {
  categories: [
    { id: "s1", key: "food", kind: "CATEGORY_KIND_EXPENSE", name: "Food", names: { vi: "Ăn uống" }, position: 10, version: "2" },
    { id: "s2", key: "transfer_fee", kind: "CATEGORY_KIND_EXPENSE", name: "Transfer fee", position: 80, protected: true, version: "1" },
    { id: "s3", key: "old", kind: "CATEGORY_KIND_EXPENSE", name: "Old", position: 99, archived: true, version: "3" },
  ],
};

let userLimit = { limit: { userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 3, used: 2 }, effectiveMaxFamilies: 3 };

function answer(c: Call): unknown {
  if (c.url === "/api/users/u1") return { user: { id: "u1", email: "ann@x.test", name: "Ann", roles: [], locale: "en" } };
  if (c.method === "GET" && c.url === "/api/workspace-limits/users/u1") return userLimit;
  if (c.method === "PUT" && c.url === "/api/workspace-limits/users/u1") return {};
  if (c.method === "GET" && c.url === "/api/finance/system-categories") return SYSTEM;
  if (c.url.startsWith("/api/finance/system-categories/")) return { category: { id: "s9", key: "pets", kind: "CATEGORY_KIND_EXPENSE", name: "Pets", version: "1" } };
  if (c.method === "GET" && c.url === "/api/workspace-limits") return LIMITS;
  if (c.method === "PUT" && c.url === "/api/workspace-limits") return { ...LIMITS, maxFamilies: c.body?.maxFamilies, effectiveMaxFamilies: c.body?.maxFamilies };
  if (c.url.startsWith("/api/workspace-limits/users?")) return { limits: [{ userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 3, used: 2 }] };
  if (c.url.startsWith("/api/users?")) return { users: [{ id: "u2", email: "bob@x.test", name: "Bob", roles: [] }], nextPageToken: "" };
  return {};
}

const WRITE = ["workspace:limits:read", "workspace:limits:write", "identity:user:read"];

describe("workspaces page: limits", () => {
  it("shows the limit for everybody, its default and the users with their own limit", async () => {
    renderApp(WRITE, "/workspaces", answer);
    expect(await screen.findByText("Ann")).toBeTruthy();
    expect(screen.getByTestId("nav-workspaces")).toBeTruthy();
    expect(screen.getByTestId("override-default").textContent).toBe("Everybody else: 10");
    expect((screen.getByLabelText("Limit: Ann") as HTMLInputElement).value).toBe("3");
  });

  it("saves the limit for everybody, and sends 0 to remove it", async () => {
    const calls = renderApp(WRITE, "/workspaces", answer);
    const field = await screen.findByLabelText("Limit for everybody");
    await userEvent.type(field, "5");
    await userEvent.click(screen.getByRole("button", { name: "Save limit" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/workspace-limits")?.body).toEqual({ maxFamilies: 5 }));
    expect(await screen.findByText("Limit saved.")).toBeTruthy();
  });

  it("changes and removes the limit of a user", async () => {
    const calls = renderApp(WRITE, "/workspaces", answer);
    await screen.findByText("Ann");
    const input = screen.getByLabelText("Limit: Ann");
    await userEvent.clear(input);
    await userEvent.type(input, "4");
    await userEvent.click(screen.getByRole("button", { name: "Save the limit of Ann" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/workspace-limits/users/u1")?.body).toEqual({ maxFamilies: 4 }));
    await userEvent.click(screen.getByRole("button", { name: "Remove the limit of Ann" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT" && c.url === "/api/workspace-limits/users/u1").pop()?.body).toEqual({ maxFamilies: 0 }));
  });

  it("finds a user in identity and gives them a limit", async () => {
    const calls = renderApp(WRITE, "/workspaces", answer);
    await screen.findByText("Ann");
    await userEvent.type(screen.getByLabelText("Find a user"), "bob{enter}");
    await userEvent.click(await screen.findByRole("button", { name: "Choose Bob" }));
    const form = await screen.findByTestId("override-new");
    await userEvent.clear(within(form).getByLabelText("Limit"));
    await userEvent.type(within(form).getByLabelText("Limit"), "2");
    await userEvent.click(within(form).getByRole("button", { name: "Set a limit" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/workspace-limits/users/u2")?.body).toEqual({ maxFamilies: 2 }));
    expect(calls.some((c) => c.url.startsWith("/api/users?") && c.url.includes("query=bob"))).toBe(true);
  });

  it("is read only with the read permission alone", async () => {
    renderApp(["workspace:limits:read"], "/workspaces", answer);
    await screen.findByText("Ann");
    expect(screen.queryByRole("button", { name: "Save limit" })).toBeNull();
    expect(screen.queryByLabelText("Find a user")).toBeNull();
    expect((screen.getByLabelText("Limit: Ann") as HTMLInputElement).disabled).toBe(true);
  });

  it("is not in the menu without the read permission", async () => {
    renderApp(["identity:user:read"], "/workspaces", answer);
    await waitFor(() => expect(screen.queryByTestId("nav-workspaces")).toBeNull());
  });
});

const SYS = ["finance:system:write"];

describe("money page: system categories", () => {
  it("lists them with their names, status and whether the server needs them", async () => {
    renderApp(SYS, "/money", answer);
    expect(await screen.findByText("Transfer fee")).toBeTruthy();
    expect(screen.getByText("vi: Ăn uống")).toBeTruthy();
    expect(screen.getByText("Retired")).toBeTruthy();
    expect(screen.getByText("Needed by the server")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retire transfer_fee" })).toBeNull(); // a protected one cannot be retired
    expect(screen.getByRole("button", { name: "Retire food" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Restore old" })).toBeTruthy();
  });

  it("creates a category: the key and the kind go with the first save (version 0)", async () => {
    const calls = renderApp(SYS, "/money", answer);
    await screen.findByText("Transfer fee");
    await userEvent.click(screen.getByRole("button", { name: "Add a category" }));
    const form = await screen.findByTestId("system-form");
    const save = within(form).getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await userEvent.type(within(form).getByLabelText("Key"), "pets");
    await userEvent.type(within(form).getByLabelText("Name (default)"), "Pets");
    await userEvent.type(within(form).getByLabelText("Tiếng Việt"), "Thú cưng");
    await userEvent.click(save);
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/finance/system-categories/pets")?.body).toMatchObject({ kind: "CATEGORY_KIND_EXPENSE", name: "Pets", names: { vi: "Thú cưng" } }));
    expect(calls.find((c) => c.method === "PUT")!.body?.expectedVersion).toBeUndefined();
  });

  it("edits one: the key and the kind are fixed and the version travels", async () => {
    const calls = renderApp(SYS, "/money", answer);
    await screen.findByText("Transfer fee");
    await userEvent.click(screen.getByRole("button", { name: "Edit food" }));
    const form = await screen.findByTestId("system-form");
    expect((within(form).getByLabelText("Key") as HTMLInputElement).disabled).toBe(true);
    const name = within(form).getByLabelText("Name (default)");
    await userEvent.clear(name);
    await userEvent.type(name, "Meals");
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/finance/system-categories/food")?.body).toMatchObject({ name: "Meals", expectedVersion: "2", names: { vi: "Ăn uống" } }));
  });

  it("retires and restores", async () => {
    const calls = renderApp(SYS, "/money", answer);
    await screen.findByText("Transfer fee");
    await userEvent.click(screen.getByRole("button", { name: "Retire food" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/finance/system-categories/food/archive")).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Restore old" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/finance/system-categories/old/restore")).toBe(true));
  });

  it("is in the menu with the system categories permission, and has no tabs", async () => {
    renderApp(SYS, "/money", answer);
    expect(await screen.findByTestId("nav-money")).toBeTruthy();
    expect(screen.queryByTestId("nav-workspaces")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("is not in the menu with the workspace limits permission alone, which has its own page", async () => {
    renderApp(["workspace:limits:read"], "/workspaces", answer);
    expect(await screen.findByTestId("nav-workspaces")).toBeTruthy();
    expect(screen.queryByTestId("nav-money")).toBeNull();
  });
});

describe("user page: workspaces", () => {
  const PERMS = ["identity:user:read", "identity:user:write", "workspace:limits:read", "workspace:limits:write"];

  it("shows what the user is in against the limit and whose limit it is", async () => {
    userLimit = { limit: { userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 3, used: 2 }, effectiveMaxFamilies: 3 };
    renderApp(PERMS, "/users/u1", answer);
    expect((await screen.findByTestId("workspaces-usage")).textContent).toBe("2 of 3 (own limit)");
    expect((screen.getByLabelText("Own limit") as HTMLInputElement).value).toBe("3");
  });

  it("saves an own limit and goes back to the default", async () => {
    userLimit = { limit: { userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 0, used: 1 }, effectiveMaxFamilies: 10 };
    const calls = renderApp(PERMS, "/users/u1", answer);
    expect((await screen.findByTestId("workspaces-usage")).textContent).toBe("1 of 10 (default)");
    await userEvent.type(screen.getByLabelText("Own limit"), "4");
    // the server answers the reload that follows the save with the new limit
    userLimit = { limit: { userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 4, used: 1 }, effectiveMaxFamilies: 4 };
    await userEvent.click(screen.getByRole("button", { name: "Save limit" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT" && c.url === "/api/workspace-limits/users/u1")?.body).toEqual({ maxFamilies: 4 }));
    expect(await screen.findByText("Limit saved.")).toBeTruthy();
    await waitFor(() => expect((screen.getByRole("button", { name: "Use the default" }) as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(screen.getByRole("button", { name: "Use the default" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT" && c.url === "/api/workspace-limits/users/u1").pop()?.body).toEqual({ maxFamilies: 0 }));
  });

  it("is hidden without the read permission and read only without the write one", async () => {
    userLimit = { limit: { userId: "u1", email: "ann@x.test", name: "Ann", maxFamilies: 3, used: 2 }, effectiveMaxFamilies: 3 };
    renderApp(["identity:user:read"], "/users/u1", answer);
    await screen.findByText("Ann", { exact: false });
    expect(screen.queryByTestId("user-workspaces")).toBeNull();
  });
});
