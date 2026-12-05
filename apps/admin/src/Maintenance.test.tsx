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

const PERM = ["system:maintenance:write"];

function renderApp(perms: string[], route: string, state: Record<string, unknown> = { mode: "off" }) {
  const calls: Call[] = [];
  const me: Me = { sub: "ann", roles: ["admin"], scopes: [], perms, allowed: allowedOf(perms), amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = String(url);
      if (u.endsWith("/auth/me")) return new Response(JSON.stringify(me), { status: 200 });
      if (u.endsWith("/api/ui-style")) return new Response(JSON.stringify({ uiStyle: "saas", uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" } }), { status: 200 });
      const method = init?.method ?? "GET";
      if (u.endsWith("/api/system/maintenance")) {
        if (method === "GET") return new Response(JSON.stringify(state), { status: 200 });
        calls.push({ method, url: "/api/system/maintenance", body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined });
        return new Response(JSON.stringify(method === "DELETE" ? { mode: "off" } : { mode: (JSON.parse(String(init?.body)) as { mode: string }).mode }), { status: 200 });
      }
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

describe("maintenance page", () => {
  it("is hidden without the permission and shown with it", async () => {
    renderApp([], "/");
    await screen.findByTestId("user-menu");
    expect(screen.queryByTestId("nav-maintenance")).toBeNull();
  });

  it("has a menu entry with the permission", async () => {
    renderApp(PERM, "/");
    expect(await screen.findByTestId("nav-maintenance")).toBeInTheDocument();
  });

  it("shows the state that is running", async () => {
    renderApp(PERM, "/maintenance", { mode: "announce", message: "Upgrade tonight", retry_after: 300, expires_at: "2030-01-01T01:00:00Z" });
    await waitFor(() => expect(screen.getByTestId("maintenance-current")).toHaveTextContent("Maintenance is announced"));
    expect(screen.getAllByText("Upgrade tonight").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Switch off" })).toBeInTheDocument();
  });

  it("announces with a message, a start time and a duration", async () => {
    const calls = renderApp(PERM, "/maintenance");
    await screen.findByTestId("maintenance-current");
    await userEvent.type(screen.getByLabelText("Message for the users"), "Back at 8");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "PUT", url: "/api/system/maintenance", body: { mode: "announce", message: "Back at 8", ttl_seconds: 3600 } });
    expect(calls[0]?.body).not.toHaveProperty("starts_at");
    expect(await screen.findByText("Maintenance state saved")).toBeInTheDocument();
  });

  it("asks before it blocks, and does nothing when cancelled", async () => {
    const calls = renderApp(PERM, "/maintenance");
    await screen.findByTestId("maintenance-current");
    await userEvent.click(screen.getByRole("combobox", { name: "Mode" }));
    await userEvent.click(await screen.findByRole("option", { name: "Block" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("Block the web apps?")).toBeInTheDocument();
    expect(screen.getByText(/You keep access to this page/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(calls).toHaveLength(0);
  });

  it("blocks after the confirmation", async () => {
    const calls = renderApp(PERM, "/maintenance");
    await screen.findByTestId("maintenance-current");
    await userEvent.click(screen.getByRole("combobox", { name: "Mode" }));
    await userEvent.click(await screen.findByRole("option", { name: "Block" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await userEvent.click(await screen.findByRole("button", { name: "Block now" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "PUT", body: { mode: "block", ttl_seconds: 3600 } });
  });

  it("switches off with a DELETE", async () => {
    const calls = renderApp(PERM, "/maintenance", { mode: "block", retry_after: 300 });
    await userEvent.click(await screen.findByRole("button", { name: "Switch off" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ method: "DELETE", url: "/api/system/maintenance" });
    expect(await screen.findByText("Maintenance is switched off")).toBeInTheDocument();
  });
});
