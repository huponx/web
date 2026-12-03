import { render, screen, waitFor } from "@testing-library/react";
import { createClient } from "./client";
import type { Me } from "./client";
import { AuthProvider, Can, RequireAuth } from "./react";

const base: Me = { sub: "u1", roles: [], scopes: [], perms: ["identity:role:read"], allowed: ["GET /api/roles", "bill.invoices"], amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" };

function make(status: number, me?: Me, storedAttempt = false) {
  const navigated: string[] = [];
  const store = new Map<string, string>(storedAttempt ? [["auth:login-attempt", `2:${Date.now()}`]] : []);
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async () => new Response(me ? JSON.stringify(me) : null, { status }),
    navigate: (u) => navigated.push(u),
    href: () => "https://dict.example.com/",
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
  });
  return { client, navigated };
}

describe("RequireAuth", () => {
  it("renders the children for a signed in user", async () => {
    const { client } = make(200, base);
    render(
      <AuthProvider client={client}>
        <RequireAuth loading="loading">secret</RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText("secret")).toBeTruthy();
  });

  it("starts the login when nobody is signed in", async () => {
    const { client, navigated } = make(401);
    render(
      <AuthProvider client={client}>
        <RequireAuth loading="loading">secret</RequireAuth>
      </AuthProvider>,
    );
    await waitFor(() => expect(navigated).toHaveLength(1));
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("does not loop: a second attempt in a row with no session shows the error", async () => {
    const { client, navigated } = make(401, undefined, true);
    render(
      <AuthProvider client={client}>
        <RequireAuth error={({ message }) => <p>{message}</p>}>secret</RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText(/cookie was not kept/)).toBeTruthy();
    expect(navigated).toHaveLength(0);
  });

  it("shows the signing out text on the page the sign out returns to", async () => {
    const { client } = make(401);
    await client.logout();
    render(
      <AuthProvider client={client}>
        <RequireAuth loading="signing in" signingOut="signing out">
          secret
        </RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText("signing out")).toBeTruthy();
    expect(screen.queryByText("signing in")).toBeNull();
  });

  it("shows the signing in text when nobody signed out", async () => {
    const { client } = make(401);
    render(
      <AuthProvider client={client}>
        <RequireAuth loading="signing in" signingOut="signing out">
          secret
        </RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText("signing in")).toBeTruthy();
  });

  it("shows the error when the gateway is down", async () => {
    const { client } = make(503);
    render(
      <AuthProvider client={client}>
        <RequireAuth error={({ message }) => <p>{message}</p>}>secret</RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText("HTTP 503")).toBeTruthy();
  });
});

describe("Can", () => {
  it("shows or hides by route", async () => {
    const { client } = make(200, base);
    render(
      <AuthProvider client={client}>
        <RequireAuth>
          <Can route="GET /api/roles">
            <span>read</span>
          </Can>
          <Can route="PUT /api/roles/{role}" fallback={<span>no write</span>}>
            <span>write</span>
          </Can>
          <Can any={["GET /api/clients", "GET /api/roles"]}>
            <span>any</span>
          </Can>
          <Can all={["GET /api/clients", "GET /api/roles"]} fallback={<span>not all</span>}>
            <span>all</span>
          </Can>
        </RequireAuth>
      </AuthProvider>,
    );
    expect(await screen.findByText("read")).toBeTruthy();
    expect(screen.getByText("no write")).toBeTruthy();
    expect(screen.getByText("any")).toBeTruthy();
    expect(screen.getByText("not all")).toBeTruthy();
    expect(screen.queryByText("write")).toBeNull();
    expect(screen.queryByText("all")).toBeNull();
  });
});
