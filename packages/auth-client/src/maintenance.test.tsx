import { act, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { createClient } from "./client";
import type { Maintenance } from "./client";
import { MaintenanceBanner } from "./maintenance";
import { AuthProvider } from "./react";

const resources = {
  en: { translation: { maintenance: { announce: "Soon", announceAt: "At {{time}}", block: "Under maintenance", retry: "Retry in {{minutes}} min", close: "Close" } } },
};

function setup(initial: Maintenance, onEnd = vi.fn()) {
  let state = initial;
  let calls = 0;
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/system/maintenance") {
        calls++;
        return new Response(JSON.stringify(state), { status: 200 });
      }
      if (url.pathname === "/auth/me") return new Response(JSON.stringify({ csrf_token: "c", allowed: [] }), { status: 200 });
      return new Response(JSON.stringify({ error: { code: "maintenance", message: "down" } }), { status: 503 });
    },
    navigate: () => undefined,
    href: () => "https://app.example.com/",
    storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
  });
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({ lng: "en", resources, interpolation: { escapeValue: false } });
  render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider client={client}>
        <MaintenanceBanner onEnd={onEnd} />
      </AuthProvider>
    </I18nextProvider>,
  );
  return { client, onEnd, set: (s: Maintenance) => (state = s), calls: () => calls };
}

describe("MaintenanceBanner", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("shows nothing when off", async () => {
    setup({ mode: "off" });
    await act(async () => {});
    expect(screen.queryByTestId("maintenance-banner")).toBeNull();
  });

  it("shows an announcement that can be closed", async () => {
    setup({ mode: "announce", message: "Back at 10", starts_at: "2030-01-01T10:00:00Z" });
    expect(await screen.findByText("Back at 10")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("shows a block that cannot be closed, with the retry time", async () => {
    setup({ mode: "block", message: "DB move", retry_after: 300 });
    expect(await screen.findByText("Under maintenance")).toBeTruthy();
    expect(screen.getByText("Retry in 5 min")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("polls, follows the mode and calls onEnd when a block ends", async () => {
    const t = setup({ mode: "announce" });
    await screen.findByText("Soon");
    t.set({ mode: "block" });
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(await screen.findByText("Under maintenance")).toBeTruthy();
    t.set({ mode: "off" });
    await act(async () => vi.advanceTimersByTimeAsync(15_000));
    expect(screen.queryByTestId("maintenance-banner")).toBeNull();
    expect(t.onEnd).toHaveBeenCalledTimes(1);
  });

  it("asks at once when an API call answers `maintenance`", async () => {
    const t = setup({ mode: "off" });
    await act(async () => {});
    t.set({ mode: "block" });
    await act(async () => {
      await expect(t.client.api("GET", "/api/x")).rejects.toMatchObject({ code: "maintenance" });
    });
    expect(await screen.findByText("Under maintenance")).toBeTruthy();
  });
});

describe("client.maintenance", () => {
  it("reads as off when the gateway fails", async () => {
    const c = createClient({ apiBase: "https://x", fetch: async () => new Response("no", { status: 502 }) });
    expect(await c.maintenance()).toEqual({ mode: "off" });
    const d = createClient({ apiBase: "https://x", fetch: async () => Promise.reject(new Error("net")) });
    expect(await d.maintenance()).toEqual({ mode: "off" });
  });
});
