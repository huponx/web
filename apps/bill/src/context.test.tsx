import { act, screen, waitFor } from "@testing-library/react";
import { fakeApi, renderPage } from "./test-utils";
import { useBill } from "./context";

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

function Page() {
  const { tick } = useBill();
  return <output data-testid="tick">{tick}</output>;
}

beforeEach(() => {
  FakeEventSource.all = [];
  vi.stubGlobal("EventSource", FakeEventSource);
});
afterEach(() => vi.unstubAllGlobals());

describe("realtime", () => {
  it("opens the events of the workspace and reads again once per burst of events", async () => {
    const api = fakeApi();
    renderPage(<Page />, { api });
    await screen.findByTestId("tick");
    await waitFor(() => expect(FakeEventSource.all).toHaveLength(1));
    const es = FakeEventSource.all[0]!;
    expect(es.url).toBe("https://api.example.com/api/billing/workspaces/w1/events");
    expect(api.accounts).toHaveBeenCalledTimes(1);
    // the ready that follows the load, a heartbeat: nothing to read again
    act(() => {
      es.send({ ready: true });
      es.send({ heartbeat: true });
    });
    // a burst: the write of another tab and its echo
    act(() => {
      es.send({ entity: "bills" });
      es.send({ entity: "bills" });
      es.send({ entity: "templates" });
    });
    await waitFor(() => expect(api.accounts).toHaveBeenCalledTimes(2));
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(api.accounts).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("tick")).toHaveTextContent("1");
  });
});
