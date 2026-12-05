import { AuthProvider, createClient } from "@huponx/auth-client";
import type { Me } from "@huponx/auth-client";
import { StyleProvider, ThemeProvider } from "@huponx/ui-kit";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { allowedOf } from "./test-rules";

interface Call {
  method: string;
  url: string;
  body?: Record<string, unknown>;
}

const SPEC = JSON.stringify({
  fields: [{ key: "username" }, { key: "password", secret: true }],
  datasets: [{ id: "invoices" }, { id: "usage" }],
});
const SPEC_V1 = JSON.stringify({ fields: [{ key: "user" }] });
const PROVIDER = {
  id: "evn",
  name: "EVN",
  enabled: false,
  specVersion: 2,
  kinds: ["invoice"],
  tested: true,
};

function renderApp(perms: string[], route: string, answer: (c: Call) => unknown) {
  const calls: Call[] = [];
  const me: Me = {
    sub: "ann",
    roles: ["admin"],
    scopes: [],
    perms,
    allowed: allowedOf(perms),
    amr: [],
    csrf_token: "c",
    expires_at: "2030-01-01T00:00:00Z",
  };
  const client = createClient({
    apiBase: "https://api.example.com",
    fetch: async (url, init) => {
      const u = String(url);
      if (u.endsWith("/auth/me")) return new Response(JSON.stringify(me), { status: 200 });
      if (u.endsWith("/api/ui-style"))
        return new Response(
          JSON.stringify({
            uiStyle: "saas",
            uiPalettes: { saas: "aurora", glass: "ocean", mono: "aurora" },
          }),
          { status: 200 },
        );
      const call: Call = {
        method: init?.method ?? "GET",
        url: u.replace("https://api.example.com", ""),
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
      };
      calls.push(call);
      return new Response(JSON.stringify(answer(call)), { status: 200 });
    },
    navigate: () => undefined,
    storage: {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    },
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

const ADMIN = ["integration:provider:admin"];
const answer = (c: Call): unknown => {
  if (c.method === "GET" && c.url === "/api/integration/admin/providers") return { providers: [PROVIDER] };
  if (c.method === "GET" && c.url === "/api/integration/admin/providers/evn") {
    return {
      provider: PROVIDER,
      specJson: SPEC,
      history: [
        { specVersion: 1, specJson: SPEC_V1, changedBy: "bob" },
        { specVersion: 2, specJson: SPEC, changedBy: "ann" },
      ],
    };
  }
  if (c.method === "PUT") return { provider: { ...PROVIDER, enabled: c.body?.enabled === true } };
  if (c.url.endsWith("/test")) {
    return {
      ok: true,
      recordCount: 1,
      trace: [
        {
          step: "login",
          host: "evn.example",
          method: "POST",
          status: 200,
          note: "ok",
          durationMs: "42",
        },
      ],
      samples: [
        {
          id: "r1",
          dataset: "invoices",
          kind: "invoice",
          externalKey: "k1",
          payloadJson: '{"amount":1000,"currency":"VND"}',
        },
      ],
    };
  }
  return {};
};

describe("integrations menu", () => {
  it("is shown only with the capability and the page is guarded", async () => {
    renderApp([], "/", answer);
    await screen.findByTestId("user-menu");
    expect(screen.queryByTestId("nav-integrations")).toBeNull();
  });
  it("shows the item for integration.admin", async () => {
    renderApp(ADMIN, "/", answer);
    expect(await screen.findByRole("link", { name: "Integrations" })).toBeTruthy();
  });
  it("does not serve the page without it", async () => {
    const calls = renderApp([], "/integrations", answer);
    expect(await screen.findByText("You are not allowed to see this page.")).toBeTruthy();
    expect(calls.some((c) => c.url.startsWith("/api/integration"))).toBe(false);
  });
});

describe("integrations page", () => {
  it("lists the providers and switches one on with the stored spec", async () => {
    const calls = renderApp(ADMIN, "/integrations", answer);
    expect(await screen.findByText("EVN")).toBeTruthy();
    expect(screen.getByText("v2")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("switch", { name: "Enable EVN" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.url).toBe("/api/integration/admin/providers/evn");
    expect(put.body).toEqual({ name: "EVN", enabled: true, specJson: SPEC });
    // the stored spec was read first
    expect(calls.findIndex((c) => c.url === "/api/integration/admin/providers/evn" && c.method === "GET")).toBeLessThan(calls.findIndex((c) => c.method === "PUT"));
  });

  it("edits the spec: shows version and test state, refuses invalid JSON, saves, and loads an old version", async () => {
    const calls = renderApp(ADMIN, "/integrations", answer);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit EVN" }));
    const editor = await screen.findByTestId("integration-editor");
    expect(within(editor).getByTestId("spec-version")).toHaveTextContent("Spec version 2");
    expect(within(editor).getAllByText("Tested").length).toBeGreaterThan(0);
    const box = within(editor).getByLabelText("Spec (JSON)") as HTMLTextAreaElement;
    expect(box.value).toBe(SPEC);

    fireEvent.change(box, { target: { value: '{"fields": [' } });
    expect(await within(editor).findByText(/Not valid JSON/)).toBeTruthy();
    expect(within(editor).getByRole("button", { name: "Save" })).toBeDisabled();

    // an old version goes into the editor, and is saved as a new one
    const history = within(editor).getByTestId("spec-history");
    await user.click(
      within(history).getByRole("button", {
        name: "Load version 1 into the editor",
      }),
    );
    expect(box.value).toBe(SPEC_V1);
    expect(within(editor).queryByText(/Not valid JSON/)).toBeNull();
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({
      name: "EVN",
      enabled: false,
      specJson: SPEC_V1,
    });
    expect(await screen.findByText("Provider saved.")).toBeTruthy();
  });

  it("starts a new provider from a template, formats, and shows where the JSON is broken", async () => {
    renderApp(ADMIN, "/integrations", answer);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add a provider" }));
    const editor = await screen.findByTestId("integration-editor");
    const box = within(editor).getByLabelText("Spec (JSON)") as HTMLTextAreaElement;
    // not an empty {}: a spec that works as a shape, with the line numbers beside it
    expect(JSON.parse(box.value).datasets[0].kind).toBe("invoice");
    expect(within(editor).getByTestId("spec-gutter").children.length).toBe(box.value.split("\n").length);

    fireEvent.change(box, { target: { value: '{"a":1,\n"b": [1,2,}' } });
    const err = await within(editor).findByTestId("spec-json-error");
    expect(err).toHaveTextContent(/line 2, column \d+/);
    expect(within(editor).getByTestId("spec-format")).toBeDisabled();
    expect(within(editor).getByTestId("spec-check")).toBeDisabled();

    fireEvent.change(box, { target: { value: '{"a":1,"b":[1,2]}' } });
    await user.click(within(editor).getByTestId("spec-format"));
    expect(box.value).toBe('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}\n');
  });

  it("inserts two spaces on Tab and asks before a template replaces what is typed", async () => {
    renderApp(ADMIN, "/integrations", answer);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add a provider" }));
    const editor = await screen.findByTestId("integration-editor");
    const box = within(editor).getByLabelText("Spec (JSON)") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '{"x":1}' } });
    box.setSelectionRange(1, 1);
    fireEvent.keyDown(box, { key: "Tab" });
    expect(box.value).toBe('{  "x":1}');
    await user.click(within(editor).getByRole("combobox", { name: "Start from a template" }));
    await user.click(await screen.findByRole("option", { name: /Usage by day/ }));
    await user.click(await screen.findByRole("button", { name: "Replace" }));
    expect(JSON.parse(box.value).datasets[0].kind).toBe("usage");
  });

  it("checks the spec with the service and shows what it found, or what is wrong", async () => {
    let reply: unknown = {
      ok: true,
      datasets: ["bills", "daily"],
      kinds: ["invoice", "usage"],
      fields: [{ key: "username", label: "username" }],
    };
    const calls = renderApp(ADMIN, "/integrations", (c) => (c.url === "/api/integration/admin/provider-spec/validate" ? reply : answer(c)));
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add a provider" }));
    const editor = await screen.findByTestId("integration-editor");
    await user.click(within(editor).getByTestId("spec-check"));
    expect(await within(editor).findByTestId("spec-check-ok")).toHaveTextContent(/bills, daily.*invoice, usage.*username/);
    const sent = calls.find((c) => c.url.endsWith("/provider-spec/validate"))!;
    expect(sent.method).toBe("POST");
    expect(JSON.parse(String(sent.body?.specJson)).allowedHosts).toEqual(["api.example.com"]);

    reply = {
      ok: false,
      error: 'dataset "bills": step 2: map.amountMinor: unknown function "nofunc"',
    };
    await user.click(within(editor).getByTestId("spec-check"));
    expect(await within(editor).findByTestId("spec-check-error")).toHaveTextContent(/dataset "bills".*nofunc/);
    // a change makes the last answer stale
    fireEvent.change(within(editor).getByLabelText("Spec (JSON)"), {
      target: { value: "{}" },
    });
    expect(within(editor).queryByTestId("spec-check-error")).toBeNull();
  });

  it("tests the spec of the editor with credentials that are sent in the test request only", async () => {
    const calls = renderApp(ADMIN, "/integrations", answer);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit EVN" }));
    await user.click(await screen.findByRole("button", { name: "Next: Test" }));
    const panel = await screen.findByTestId("integration-test");
    const password = within(panel).getByLabelText("password") as HTMLInputElement;
    expect(password.type).toBe("password");
    expect(password.autocomplete).toBe("new-password");
    expect((within(panel).getByLabelText("username") as HTMLInputElement).type).toBe("text");
    await user.type(within(panel).getByLabelText("username"), "ann");
    await user.type(password, "s3cret!");
    await user.click(within(panel).getByRole("combobox", { name: "Dataset" }));
    await user.click(await screen.findByRole("option", { name: "usage" }));
    await user.click(within(panel).getByRole("button", { name: "Run test" }));

    const result = await screen.findByTestId("test-result");
    expect(result).toHaveTextContent("The test passed (1 records).");
    const trace = within(result).getByRole("row", { name: /login/ });
    for (const cell of ["POST", "evn.example", "200", "42", "ok"]) expect(within(trace).getByText(cell)).toBeTruthy();
    expect(within(result).getByTestId("sample").textContent).toBe('{\n  "amount": 1000,\n  "currency": "VND"\n}');

    const post = calls.filter((c) => c.method === "POST");
    expect(post).toHaveLength(1);
    expect(post[0]!.url).toBe("/api/integration/admin/providers/evn/test");
    expect(post[0]!.body).toEqual({
      specJson: SPEC,
      values: { username: "ann", password: "s3cret!" },
      dataset: "usage",
    });
    expect(JSON.stringify(calls.filter((c) => c !== post[0]))).not.toContain("s3cret!");
  });

  it("says why a test failed", async () => {
    renderApp(ADMIN, "/integrations", (c) =>
      c.url.endsWith("/test")
        ? {
            ok: false,
            errorReason: "bad_login",
            errorMessage: "The login was refused.",
          }
        : answer(c),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit EVN" }));
    await user.click(await screen.findByRole("button", { name: "Next: Test" }));
    await user.click(within(await screen.findByTestId("integration-test")).getByRole("button", { name: "Run test" }));
    expect(await screen.findByTestId("test-result")).toHaveTextContent("The test failed: bad_login The login was refused.");
  });
});

describe("provider wizard", () => {
  it("walks spec, test and activate: a new provider is saved first, then tested, then switched on", async () => {
    let provider = {
      ...PROVIDER,
      id: "nz",
      name: "Nozza",
      enabled: false,
      tested: false,
      specVersion: 1,
    };
    const calls = renderApp(ADMIN, "/integrations", (c) => {
      if (c.method === "GET" && c.url === "/api/integration/admin/providers") return { providers: [] };
      if (c.method === "GET" && c.url === "/api/integration/admin/providers/nz") return { provider, specJson: SPEC, history: [] };
      if (c.method === "PUT") {
        provider = { ...provider, enabled: c.body?.enabled === true };
        return { provider };
      }
      if (c.url.endsWith("/test")) {
        provider = { ...provider, tested: true };
        return { ok: true, recordCount: 2, trace: [], samples: [] };
      }
      return {};
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add a provider" }));
    const editor = await screen.findByTestId("integration-editor");
    // nothing but step 1 until the spec is saved
    expect(within(editor).getByRole("button", { name: "Next: Test" })).toBeDisabled();
    expect(within(editor).getByText("Spec", { selector: "li span" }).closest("li")).toHaveAttribute("aria-current", "step");
    fireEvent.change(within(editor).getByLabelText("Spec (JSON)"), {
      target: { value: SPEC },
    });
    await user.type(within(editor).getByLabelText("Id"), "nz");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(editor).getByRole("button", { name: "Next: Test" })).toBeEnabled());

    await user.click(within(editor).getByRole("button", { name: "Next: Test" }));
    await user.click(within(await screen.findByTestId("integration-test")).getByRole("button", { name: "Run test" }));
    await screen.findByTestId("test-result");

    await user.click(screen.getByRole("button", { name: "Next: Activate" }));
    const activate = await screen.findByTestId("integration-activate");
    await user.click(await within(activate).findByRole("button", { name: "Switch on" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PUT")).toHaveLength(2));
    expect(calls.filter((c) => c.method === "PUT")[1]!.body).toEqual({
      name: "Nozza",
      enabled: true,
      specJson: SPEC,
    });
  });

  it("can go on to the test after a save even when the database gives the keys of the spec back in another order", async () => {
    // jsonb keeps a spec with the short keys first, not in the order they were typed
    const reversed = (s: string) => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(s) as Record<string, unknown>).reverse()));
    let stored = SPEC;
    renderApp(ADMIN, "/integrations", (c) => {
      if (c.method === "GET" && c.url === "/api/integration/admin/providers") return { providers: [PROVIDER] };
      if (c.method === "GET" && c.url === `/api/integration/admin/providers/${PROVIDER.id}`) return { provider: PROVIDER, specJson: reversed(stored), history: [] };
      if (c.method === "PUT") {
        stored = String(c.body?.specJson);
        return { provider: PROVIDER };
      }
      return {};
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit EVN" }));
    const editor = await screen.findByTestId("integration-editor");
    // the stored spec fills the editor, so Next is open; a typed change closes it until the save
    expect(within(editor).getByRole("button", { name: "Next: Test" })).toBeEnabled();
    fireEvent.change(within(editor).getByLabelText("Spec (JSON)"), { target: { value: SPEC.replace("{", '{"category":"electricity",') } });
    expect(within(editor).getByRole("button", { name: "Next: Test" })).toBeDisabled();
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(editor).getByRole("button", { name: "Next: Test" })).toBeEnabled());
  });

  it("cannot switch on a version that was not tested", async () => {
    renderApp(ADMIN, "/integrations", (c) =>
      c.method === "GET" && c.url === "/api/integration/admin/providers/evn"
        ? {
            provider: { ...PROVIDER, tested: false },
            specJson: SPEC,
            history: [],
          }
        : answer(c),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit EVN" }));
    await user.click(await screen.findByRole("button", { name: "Next: Test" }));
    await user.click(await screen.findByRole("button", { name: "Next: Activate" }));
    const activate = await screen.findByTestId("integration-activate");
    expect(within(activate).getByRole("button", { name: "Switch on" })).toBeDisabled();
    expect(within(activate).getByText(/has not passed a test/)).toBeTruthy();
  });
});
