import { AuthProvider, createClient, RequireAuth } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import type { Connection, IntegrationApi, IntegrationRecord, Provider } from "@huponx/integration-client";
import { StyleProvider, ThemeProvider, ToastProvider, UiMessagesProvider } from "@huponx/ui-kit";
import type { Workspace } from "@huponx/workspace-client";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import { EvnProvider } from "./context";
import i18n from "./i18n";
import { addDays } from "./lib/dates";
import { uiMessages } from "./messages";
import { allowedOf } from "./test-rules";

export const USE = ["workspace:workspace:read", "integration:connection:use"];
export const NO_INTEGRATION = ["workspace:workspace:read"];
/** The day every test starts on. */
export const TODAY = "2026-12-10";

export const mkProvider = (over: Partial<Provider> = {}): Provider => ({ id: "evn-p", name: "EVN", enabled: true, specVersion: 1, fields: [], kinds: ["usage", "invoice"], tested: true, category: "electricity", ...over });

export const mkConnection = (over: Partial<Connection> = {}): Connection => ({
  id: "c1",
  workspaceId: "w1",
  ownerId: "ann",
  providerId: "evn-p",
  providerName: "EVN",
  label: "Home",
  params: {},
  hasCredentials: true,
  consumers: ["evn"],
  consumerSettingsJson: "",
  status: "active",
  lastErrorReason: "",
  challengeInputs: [],
  ...over,
});

const rec = (kind: string, key: string, payload: Record<string, unknown>): IntegrationRecord => ({ id: key, connectionId: "c1", dataset: "d", kind, externalKey: key, payloadJson: JSON.stringify(payload) });

export const usageRec = (date: string, quantity: number, over: Record<string, unknown> = {}): IntegrationRecord =>
  rec("usage", `${over.meterId ?? "m1"}-${date}`, { meterId: "m1", granularity: "day", periodStart: date, quantity, unit: "kWh", ...over });

export const invoiceRec = (period: string, amountMinor: number, paid = true): IntegrationRecord => rec("invoice", `inv-${period}`, { amountMinor, period, paid });

/** Daily records from `from` to `to`, each with the kWh `kwh(date)` (or the same number). */
export function series(from: string, to: string, kwh: number | ((date: string) => number), over: Record<string, unknown> = {}): IntegrationRecord[] {
  const out: IntegrationRecord[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(usageRec(d, typeof kwh === "number" ? kwh : kwh(d), over));
  return out;
}

type Fake = { [K in keyof IntegrationApi]: ReturnType<typeof vi.fn> };

/** A fake `integrationApi`: one EVN account with these records; a test replaces the calls it cares about. */
export function fakeApi(records: IntegrationRecord[] = [], over: Partial<Record<keyof IntegrationApi, unknown>> = {}): IntegrationApi & Fake {
  const base = {
    providers: async () => [mkProvider()],
    connections: async () => [mkConnection()],
    records: async (_w: string, _c: string, q: { kind?: string }) => ({ records: records.filter((r) => !q.kind || r.kind === q.kind), next: "" }),
    updateConnection: async (_w: string, _c: string, change: { consumers?: string[]; consumerSettingsJson?: string }) => mkConnection({ consumers: change.consumers ?? [], consumerSettingsJson: change.consumerSettingsJson ?? "" }),
    createConnection: async () => mkConnection(),
    deleteConnection: async () => ({}),
    syncConnection: async () => mkConnection(),
    resumeConnection: async () => ({ ok: true, errorReason: "", errorMessage: "", connection: mkConnection() }),
  };
  const api: Record<string, unknown> = {};
  for (const [k, v] of Object.entries({ ...base, ...over })) api[k] = vi.fn(v as (...a: unknown[]) => unknown);
  return api as never;
}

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
  /** The day it is for the app. */
  today?: string;
}

/** A page of the app inside what it needs: the session, the workspace `w1`, the provider with a fake API, the router. */
export function renderPage(page: ReactElement, o: RenderOptions = {}) {
  const perms = o.perms ?? USE;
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
  const workspace: Workspace = { id: "w1", kind: "personal", name: "", role: "owner", memberCount: 1 };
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
                      <EvnProvider workspace={workspace} api={api} today={o.today ?? TODAY}>
                        <Routes>
                          <Route path="*" element={page} />
                        </Routes>
                      </EvnProvider>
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
  return { ...result, api, i18n };
}
