import { HIDDEN_GRACE_MS, openStream } from "./stream";
import type { AuthClient } from "./client";

class FakeEventSource {
  static last: FakeEventSource | undefined;
  static count = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  closed = false;
  constructor(
    public url: string,
    public init?: EventSourceInit,
  ) {
    FakeEventSource.last = this;
    FakeEventSource.count++;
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
  FakeEventSource.count = 0;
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

describe("openStream in a tab that goes to the background", () => {
  const show = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    show("visible");
  });

  it("closes the stream a few seconds after the tab is hidden and opens it again when it is shown (a held stream takes one of the 6 connections of the host)", () => {
    const opened: string[] = [];
    const close = openStream(client, "/p", { onOpen: () => opened.push("open"), onEvent: () => undefined });
    const first = FakeEventSource.last!;
    first.onopen?.();
    show("hidden");
    vi.advanceTimersByTime(HIDDEN_GRACE_MS - 100);
    expect(first.closed).toBe(false); // a quick glance at another tab costs nothing
    vi.advanceTimersByTime(200);
    expect(first.closed).toBe(true);
    show("visible");
    const second = FakeEventSource.last!;
    expect(second).not.toBe(first);
    second.onopen?.();
    expect(opened).toEqual(["open", "open"]); // the caller learns the stream is open again and reads what it missed
    close();
    expect(second.closed).toBe(true);
  });

  it("keeps the stream when the tab is back before the grace is over", () => {
    openStream(client, "/p", { onEvent: () => undefined });
    show("hidden");
    vi.advanceTimersByTime(HIDDEN_GRACE_MS - 1000);
    show("visible");
    vi.advanceTimersByTime(HIDDEN_GRACE_MS * 2);
    expect(FakeEventSource.count).toBe(1);
    expect(FakeEventSource.last!.closed).toBe(false);
  });

  it("does not open a stream in a tab that starts hidden until it is shown, and never again after close", () => {
    show("hidden");
    const close = openStream(client, "/p", { onEvent: () => undefined });
    expect(FakeEventSource.count).toBe(0);
    show("visible");
    expect(FakeEventSource.count).toBe(1);
    close();
    show("hidden");
    show("visible");
    vi.advanceTimersByTime(HIDDEN_GRACE_MS * 2);
    expect(FakeEventSource.count).toBe(1);
  });
});
