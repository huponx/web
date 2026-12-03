import type { AuthClient } from "@huponx/auth-client";
import { UiMessagesProvider } from "@huponx/ui-kit";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { eventsPath, integrationApi } from "./api";
import { ConnectionsPage } from "./connections-page";
import { defaultLabels } from "./labels";
import { integrationLabels } from "./labels-from";

type Call = [string, string, unknown?];
function client(handler: (method: string, path: string, body?: unknown) => unknown): AuthClient & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    api: async (method: string, path: string, body?: unknown) => {
      calls.push([method, path, body]);
      return handler(method, path, body);
    },
  } as unknown as AuthClient & { calls: Call[] };
}

const PROVIDERS = [
  {
    id: "evn",
    name: "EVN",
    enabled: true,
    specVersion: 3,
    kinds: ["invoice"],
    fields: [
      { key: "username", label: "Username" },
      { key: "password", label: "Password", secret: true },
      { key: "region", label: "Region", optional: true },
    ],
  },
  { id: "water", name: "Water Co", enabled: true, fields: [{ key: "token", label: "Token", secret: true }] },
];
const CONN = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  workspaceId: "w1",
  providerId: "evn",
  providerName: "EVN",
  label: "Home power",
  params: { username: "ann" },
  hasCredentials: true,
  consumers: ["bill"],
  status: "active",
  lastSyncAt: "2026-12-01T10:00:00Z",
  lastOkAt: "2026-12-01T10:00:00Z",
  ...over,
});

const wrap = (ui: React.ReactNode) => <UiMessagesProvider value={{}}>{ui}</UiMessagesProvider>;
const CONSUMERS = [{ id: "bill", label: "Bills" }];

function setup(conns: unknown[], extra?: (m: string, p: string, b?: unknown) => unknown) {
  const c = client((method, path, body) => {
    const x = extra?.(method, path, body);
    if (x !== undefined) return x;
    if (path === "/api/integration/providers") return { providers: PROVIDERS };
    if (path === "/api/integration/workspaces/w1/connections" && method === "GET") return { connections: conns };
    if (method === "POST" && path.endsWith("/connections")) return { connection: CONN() };
    return { connection: CONN() };
  });
  const view = render(
    wrap(
      <ConnectionsPage
        api={integrationApi(c)}
        workspaceId="w1"
        labels={defaultLabels}
        consumers={CONSUMERS}
        consumerDefaults={{ bill: { direction: "payable" } }}
        consumerSettings={(id, value, onChange) => (
          <button type="button" onClick={() => onChange({ ...value, direction: "receivable" })}>
            settings of {id}: {String(value.direction)}
          </button>
        )}
      />,
    ),
  );
  return { c, ...view };
}

describe("integrationApi", () => {
  it("talks to the routes of the gateway and escapes ids", async () => {
    const c = client(() => ({}));
    const api = integrationApi(c);
    await api.connections("w/1");
    await api.syncConnection("w1", "c/1");
    await api.records("w1", "c1", { kind: "usage", from: "2026-01-01", granularity: "" });
    await api.adminProvider("a b");
    await api.adminTestProvider("p", { specJson: "{}", values: { k: "v" }, dataset: "" });
    expect(c.calls.map((x) => x.slice(0, 2))).toEqual([
      ["GET", "/api/integration/workspaces/w%2F1/connections"],
      ["POST", "/api/integration/workspaces/w1/connections/c%2F1/sync"],
      ["GET", "/api/integration/workspaces/w1/connections/c1/records?kind=usage&from=2026-01-01"],
      ["GET", "/api/integration/admin/providers/a%20b"],
      ["POST", "/api/integration/admin/providers/p/test"],
    ]);
  });
  it("sends *_set flags only for what changes and reads int64 durations", async () => {
    const c = client((m, p) => (p.endsWith("/test") ? { ok: true, trace: [{ step: "login", durationMs: "12" }] } : { connection: CONN() }));
    const api = integrationApi(c);
    await api.updateConnection("w1", "c1", { action: "pause" });
    await api.updateConnection("w1", "c1", { label: "x", consumers: ["bill"], consumerSettingsJson: "{}" });
    expect(c.calls[0]![2]).toEqual({ action: "pause" });
    expect(c.calls[1]![2]).toEqual({ setLabel: true, label: "x", setConsumers: true, consumers: ["bill"], setConsumerSettings: true, consumerSettingsJson: "{}" });
    const r = await api.adminTestProvider("p", { specJson: "{}", values: {}, dataset: "" });
    expect(r.trace[0]!.durationMs).toBe(12);
  });
});

describe("eventsPath", () => {
  it("is the stream of the workspace, escaped", () => {
    expect(eventsPath("w/1")).toBe("/api/integration/workspaces/w%2F1/events");
  });
});

describe("integrationLabels", () => {
  it("builds the labels from a translator and keeps the reason code when it has no text", () => {
    const l = integrationLabels((key: string, o?: Record<string, unknown>) => (o?.defaultValue ? String(o.defaultValue) : `${key}|${JSON.stringify(o ?? {})}`));
    expect(l.title).toBe("integration.title|{}");
    expect(l.status.action_required).toContain("integration.status.action_required");
    expect(l.errorReason("bad_login")).toBe("bad_login");
    expect(l.removeConfirm("Home")).toContain('"name":"Home"');
  });
});

describe("ConnectionsPage", () => {
  it("asks for the code a login needed, sends it once and drops it from the form", async () => {
    const user = userEvent.setup();
    let answer: Record<string, unknown> = { ok: false, errorReason: "challenge_failed", connection: CONN({ status: "action_required", challengeInputs: [{ key: "code", label: "Code" }] }) };
    const waiting = CONN({ status: "action_required", label: "Wait", challengeInputs: [{ key: "code", label: "SMS code" }], challengeExpiresAt: "2026-12-03T10:10:00Z" });
    const { c } = setup([waiting, CONN({ id: "c2", label: "Plain", status: "action_required" })], (m, p) => (m === "POST" && p.endsWith("/resume") ? answer : undefined));
    // only the account that can take an answer has the button
    expect(await screen.findAllByTestId("enter-code")).toHaveLength(1);
    await user.click(await screen.findByRole("button", { name: "Enter the code: Wait" }));
    const dialog = await screen.findByRole("dialog");
    const box = within(dialog).getByLabelText("SMS code") as HTMLInputElement;
    expect(box.type).toBe("text");
    expect(within(dialog).getByRole("button", { name: "Send the code" })).toBeDisabled();
    await user.type(box, " 000000 ");
    await user.click(within(dialog).getByRole("button", { name: "Send the code" }));
    expect(await within(dialog).findByTestId("resume-refused")).toBeTruthy();
    const post = c.calls.find((x) => x[0] === "POST" && String(x[1]).endsWith("/connections/c1/resume"))!;
    expect(post[2]).toEqual({ values: { code: "000000" } });
    // the code is gone from the form after the answer, right or wrong
    expect((within(dialog).getByLabelText("SMS code") as HTMLInputElement).value).toBe("");
    answer = { ok: true, connection: CONN() };
    await user.type(within(dialog).getByLabelText("SMS code"), "123456");
    await user.click(within(dialog).getByRole("button", { name: "Send the code" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.textContent).not.toContain("123456");
  });

  it("changes the apps that read an account and their settings after it was linked", async () => {
    const user = userEvent.setup();
    const { c } = setup([CONN({ consumers: ["bill"], consumerSettingsJson: '{"bill":{"direction":"payable","visibility":"personal"}}' })]);
    await user.click(await screen.findByRole("button", { name: "Settings: Home power" }));
    const dialog = await screen.findByRole("dialog");
    // what is stored is what the form starts from
    expect(within(dialog).getByRole("checkbox", { name: "Bills" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: /settings of bill: payable/ }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(c.calls.some((x) => x[0] === "PUT")).toBe(true));
    const put = c.calls.find((x) => x[0] === "PUT")!;
    expect(put[2]).toEqual({ setConsumers: true, consumers: ["bill"], setConsumerSettings: true, consumerSettingsJson: '{"bill":{"direction":"receivable","visibility":"personal"}}' });
  });

  it("clears the settings of an app that is unticked, and shows no Settings button when no app reads accounts", async () => {
    const user = userEvent.setup();
    const { c } = setup([CONN({ consumers: ["bill"], consumerSettingsJson: '{"bill":{"direction":"payable"}}' })]);
    await user.click(await screen.findByRole("button", { name: "Settings: Home power" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox", { name: "Bills" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(c.calls.some((x) => x[0] === "PUT")).toBe(true));
    expect(c.calls.find((x) => x[0] === "PUT")![2]).toEqual({ setConsumers: true, consumers: [], setConsumerSettings: true, consumerSettingsJson: "{}" });
  });

  it("shows one status chip per state with the last error reason", async () => {
    setup([
      CONN({ id: "a", label: "A", status: "active" }),
      CONN({ id: "b", label: "B", status: "paused" }),
      CONN({ id: "c", label: "C", status: "error", lastErrorReason: "bad_login" }),
      CONN({ id: "d", label: "D", status: "action_required", lastOkAt: undefined }),
    ]);
    await screen.findByText("A");
    const chips = screen.getAllByTestId("status-chip").map((e) => [e.getAttribute("data-status"), e.textContent]);
    expect(chips).toEqual([
      ["active", "Active"],
      ["paused", "Paused"],
      ["error", "Error"],
      ["action_required", "Action required"],
    ]);
    expect(screen.getByText("Last error: bad_login")).toBeTruthy();
    expect(screen.getByText("Never")).toBeTruthy();
    // a paused connection offers Resume, the others Pause
    expect(screen.getAllByRole("button", { name: /^Resume:/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Pause:/ })).toHaveLength(3);
  });

  it("syncs, pauses and resumes", async () => {
    const { c } = setup([CONN()]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Sync now: Home power" }));
    await waitFor(() => expect(c.calls.some(([m, p]) => m === "POST" && p === "/api/integration/workspaces/w1/connections/c1/sync")).toBe(true));
    expect(await screen.findByText("The sync is scheduled.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Pause: Home power" }));
    await waitFor(() => expect(c.calls.some(([m, , b]) => m === "PUT" && JSON.stringify(b) === JSON.stringify({ action: "pause" }))).toBe(true));
  });

  it("deletes only after the confirmation", async () => {
    const { c } = setup([CONN()]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete: Home power" }));
    expect(c.calls.some(([m]) => m === "DELETE")).toBe(false);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(c.calls.some(([m]) => m === "DELETE")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Delete: Home power" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(c.calls.some(([m, p]) => m === "DELETE" && p === "/api/integration/workspaces/w1/connections/c1")).toBe(true));
  });

  it("builds the form from the fields, with password inputs the browser must not fill", async () => {
    setup([]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Connect an account" }));
    await user.click(screen.getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "EVN" }));
    const password = screen.getByLabelText(/^Password/) as HTMLInputElement;
    expect(password.type).toBe("password");
    expect(password.autocomplete).toBe("new-password");
    expect(password.value).toBe("");
    const username = screen.getByLabelText(/^Username/) as HTMLInputElement;
    expect(username.type).toBe("text");
    expect(username.autocomplete).toBe("off");
    expect(screen.getByLabelText(/^Region/)).toBeTruthy();
    // another provider, another form
    await user.click(screen.getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "Water Co" }));
    expect(screen.queryByLabelText(/^Username/)).toBeNull();
    expect((screen.getByLabelText(/^Token/) as HTMLInputElement).type).toBe("password");
  });

  it("creates the connection with the consumers and their settings, and leaves no secret behind", async () => {
    const { c } = setup([]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Connect an account" }));
    await user.click(screen.getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "EVN" }));
    await user.type(screen.getByLabelText(/^Username/), "ann");
    await user.type(screen.getByLabelText(/^Password/), "s3cret!");
    await user.click(screen.getByRole("button", { name: "settings of bill: payable" }));
    await user.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(c.calls.some(([m, p]) => m === "POST" && p.endsWith("/connections"))).toBe(true));
    const post = c.calls.find(([m, p]) => m === "POST" && p.endsWith("/connections"))!;
    expect(post[2]).toEqual({
      providerId: "evn",
      label: "EVN",
      values: { username: "ann", password: "s3cret!" },
      consumers: ["bill"],
      consumerSettingsJson: JSON.stringify({ bill: { direction: "receivable" } }),
    });
    // the dialog is gone, and so is the password: nowhere in the DOM, not in a value, not in the text
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.innerHTML).not.toContain("s3cret!");
    expect([...document.querySelectorAll("input")].some((i) => i.value.includes("s3cret!"))).toBe(false);
    // and the list that was read after does not carry it either
    expect(JSON.stringify(c.calls.filter(([m]) => m === "GET"))).not.toContain("s3cret!");
  });

  it("clears the password when the creation fails, and keeps the rest of the form", async () => {
    const log = vi.spyOn(console, "log");
    const { c } = setup([], (m, p) => {
      if (m === "POST" && p.endsWith("/connections")) throw new Error("invalid credentials");
      return undefined;
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Connect an account" }));
    await user.click(screen.getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "EVN" }));
    await user.type(screen.getByLabelText(/^Username/), "ann");
    await user.type(screen.getByLabelText(/^Password/), "s3cret!");
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByLabelText(/^Password/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/^Username/) as HTMLInputElement).value).toBe("ann");
    expect(document.body.innerHTML).not.toContain("s3cret!");
    expect(c.calls.length).toBeGreaterThan(0);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("updates the password without ever showing the old one", async () => {
    const { c } = setup([CONN({ params: { username: "ann", password: "OLD-LEAK" } })]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Update password: Home power" }));
    const password = (await screen.findByLabelText(/^Password/)) as HTMLInputElement;
    expect(password.value).toBe("");
    expect(password.type).toBe("password");
    expect((screen.getByLabelText(/^Username/) as HTMLInputElement).value).toBe("ann");
    expect(screen.getByRole("button", { name: "Update" })).toBeDisabled();
    await user.type(password, "n3w-pass");
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(c.calls.some(([m, , b]) => m === "PUT" && JSON.stringify(b) === JSON.stringify({ values: { username: "ann", password: "n3w-pass" } }))).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.innerHTML).not.toContain("n3w-pass");
  });
});
