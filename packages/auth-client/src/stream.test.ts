import { openStream } from "./stream";
import type { AuthClient } from "./client";

class FakeEventSource {
  static last: FakeEventSource | undefined;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  closed = false;
  constructor(
    public url: string,
    public init?: EventSourceInit,
  ) {
    FakeEventSource.last = this;
  }
  close() {
    this.closed = true;
  }
  send(data: string) {
    this.onmessage?.({ data } as MessageEvent<string>);
  }
}

const client = { apiBase: "https://api.example.com" } as unknown as AuthClient;

beforeEach(() => {
  FakeEventSource.last = undefined;
  vi.stubGlobal("EventSource", FakeEventSource);
});
afterEach(() => vi.unstubAllGlobals());

describe("openStream", () => {
  it("opens the path of the gateway with the session cookie", () => {
    openStream(client, "/api/x/events", { onEvent: () => undefined });
    expect(FakeEventSource.last?.url).toBe("https://api.example.com/api/x/events");
    expect(FakeEventSource.last?.init?.withCredentials).toBe(true);
  });

  it("passes the events, skips heartbeats and what is not JSON", () => {
    const events: unknown[] = [];
    openStream(client, "/p", { onEvent: (e) => events.push(e) });
    const es = FakeEventSource.last!;
    es.send(JSON.stringify({ entity: "ledger" }));
    es.send(JSON.stringify({ heartbeat: true }));
    es.send("not json");
    es.send("null");
    es.send("42");
    expect(events).toEqual([{ entity: "ledger" }]);
  });

  it("calls onOpen and onError", () => {
    const calls: string[] = [];
    openStream(client, "/p", { onOpen: () => calls.push("open"), onError: () => calls.push("error"), onEvent: () => undefined });
    FakeEventSource.last!.onopen?.();
    FakeEventSource.last!.onerror?.();
    expect(calls).toEqual(["open", "error"]);
  });

  it("closes the stream", () => {
    const close = openStream(client, "/p", { onEvent: () => undefined });
    expect(FakeEventSource.last!.closed).toBe(false);
    close();
    expect(FakeEventSource.last!.closed).toBe(true);
  });

  it("does nothing without EventSource", () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("EventSource", undefined);
    const close = openStream(client, "/p", { onEvent: () => undefined });
    expect(FakeEventSource.last).toBeUndefined();
    expect(() => close()).not.toThrow();
  });
});
