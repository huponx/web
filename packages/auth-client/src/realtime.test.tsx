import { createClient } from "./client";
import type { Me } from "./client";
import { AuthProvider } from "./react";
import { act, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { DEBOUNCE_MS, useRealtime } from "./realtime";

class FakeEventSource {
  static all: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  closed = false;
  constructor(public url: string) {
    FakeEventSource.all.push(this);
  }
  close() {
    this.closed = true;
  }
  send(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

const me: Me = { sub: "ann", roles: [], scopes: [], perms: [], allowed: [], amr: [], csrf_token: "c", expires_at: "2030-01-01T00:00:00Z" } as unknown as Me;
const client = createClient({
  apiBase: "https://api.example.com",
  fetch: async () => new Response(JSON.stringify(me), { status: 200 }),
  navigate: () => undefined,
  storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
});

const events = (ws: string) => `/api/finance/workspaces/${ws}/events`;

function Probe({ ws, onChange }: { ws: string; onChange: () => void }) {
  useRealtime(events(ws), onChange);
  return null;
}

function mount(ws: string, onChange: () => void) {
  const wrap = (w: string): ReactNode => (
    <AuthProvider client={client}>
      <Probe ws={w} onChange={onChange} />
    </AuthProvider>
  );
  const r = render(wrap(ws));
  return { ...r, rerenderWith: (w: string) => r.rerender(wrap(w)) };
}

const es = () => FakeEventSource.all[FakeEventSource.all.length - 1]!;
const tick = (ms = DEBOUNCE_MS) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  FakeEventSource.all = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useRealtime", () => {
  it("opens the stream of the path it is given", async () => {
    mount("w1", () => undefined);
    await tick(0);
    expect(es().url).toBe("https://api.example.com/api/finance/workspaces/w1/events");
  });

  it("reloads once for a burst of events, and not for heartbeats or the first ready", async () => {
    const onChange = vi.fn();
    mount("w1", onChange);
    await tick(0);
    act(() => es().send({ ready: true }));
    act(() => es().send({ heartbeat: true }));
    await tick();
    expect(onChange).not.toHaveBeenCalled();
    act(() => {
      es().send({ entity: "ledger" });
      es().send({ entity: "accounts" });
      es().send({ entity: "ledger" });
    });
    await tick(DEBOUNCE_MS - 1);
    expect(onChange).not.toHaveBeenCalled();
    await tick(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("reloads on the ready of a reconnect", async () => {
    const onChange = vi.fn();
    mount("w1", onChange);
    await tick(0);
    act(() => es().onopen?.());
    act(() => es().send({ ready: true }));
    act(() => es().onerror?.());
    act(() => es().onopen?.());
    act(() => es().send({ ready: true }));
    await tick();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("catches up on focus and when the network returns, only while the stream is down", async () => {
    const onChange = vi.fn();
    mount("w1", onChange);
    await tick(0);
    act(() => es().onopen?.());
    act(() => window.dispatchEvent(new Event("online")));
    await tick();
    expect(onChange).not.toHaveBeenCalled();
    act(() => es().onerror?.());
    act(() => window.dispatchEvent(new Event("online")));
    await tick();
    expect(onChange).toHaveBeenCalledTimes(1);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await tick();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("closes on unmount and when the workspace changes, and drops a pending reload", async () => {
    const onChange = vi.fn();
    const { rerenderWith, unmount } = mount("w1", onChange);
    await tick(0);
    const first = es();
    act(() => first.send({ entity: "ledger" }));
    rerenderWith("w2");
    await tick(0);
    expect(first.closed).toBe(true);
    expect(es().url).toContain("/w2/events");
    await tick();
    expect(onChange).not.toHaveBeenCalled();
    unmount();
    expect(es().closed).toBe(true);
  });
});
