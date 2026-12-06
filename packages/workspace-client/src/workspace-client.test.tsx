import type { AuthClient } from "@huponx/auth-client";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import { UiMessagesProvider } from "@huponx/ui-kit";
import { workspaceApi } from "./api";
import { defaultLabels } from "./labels";
import { defaultWorkspace, landingWorkspace, useWorkspace, WorkspaceProvider } from "./provider";
import { CreateFamilyDialog, JoinWorkspace, WorkspaceSettings } from "./screens";
import { WorkspacePage } from "./workspace-page";
import { WorkspaceSidebarSwitch } from "./workspace-switch";

function client(handler: (method: string, path: string, body?: unknown) => unknown): AuthClient & { calls: [string, string, unknown?][] } {
  const calls: [string, string, unknown?][] = [];
  return {
    calls,
    api: async (method: string, path: string, body?: unknown) => {
      calls.push([method, path, body]);
      return handler(method, path, body);
    },
  } as unknown as AuthClient & { calls: [string, string, unknown?][] };
}

describe("workspaceApi", () => {
  it("reads the protojson of the gateway", async () => {
    const c = client(() => ({
      workspaces: [
        { id: "p", kind: "WORKSPACE_KIND_PERSONAL", role: "WORKSPACE_ROLE_OWNER", memberCount: 1 },
        { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_ADMIN", memberCount: 3 },
      ],
    }));
    const list = await workspaceApi(c).list();
    expect(list).toEqual([
      { id: "p", kind: "personal", name: "", role: "owner", memberCount: 1 },
      { id: "f", kind: "family", name: "Home", role: "admin", memberCount: 3 },
    ]);
  });
  it("sends the role as an enum name, the email only when given, and escapes ids", async () => {
    const c = client(() => ({ invite: { id: "i", role: "WORKSPACE_ROLE_MEMBER", status: "INVITE_STATUS_PENDING" }, link: "https://x/join/t", workspace: { id: "f" } }));
    const api = workspaceApi(c);
    const r = await api.createInvite("w/1", "member");
    expect(c.calls[0]).toEqual(["POST", "/api/workspaces/w%2F1/invites", { role: "WORKSPACE_ROLE_MEMBER" }]);
    expect(r.link).toBe("https://x/join/t");
    await api.createInvite("w1", "admin", "a@b.co");
    expect(c.calls[1]![2]).toEqual({ role: "WORKSPACE_ROLE_ADMIN", email: "a@b.co" });
    await api.setRole("w1", "u1", "admin");
    expect(c.calls[2]).toEqual(["PUT", "/api/workspaces/w1/members/u1/role", { role: "WORKSPACE_ROLE_ADMIN" }]);
    await api.acceptInvite("tok");
    expect(c.calls[3]).toEqual(["POST", "/api/workspace-invites/accept", { token: "tok" }]);
  });
  it("resets a personal workspace with the confirmation word", async () => {
    const c = client(() => ({}));
    await workspaceApi(c).reset("w/1", "RESET");
    expect(c.calls[0]).toEqual(["POST", "/api/workspaces/w%2F1/reset", { confirm: "RESET" }]);
  });
});

describe("WorkspaceSettings of a personal workspace", () => {
  const personal = { id: "p1", kind: "personal" as const, name: "", role: "owner" as const, memberCount: 1 };
  function show(workspace: typeof personal | { id: string; kind: "family"; name: string; role: "owner"; memberCount: number }, onChanged = vi.fn()) {
    const c = client(() => ({}));
    render(
      <UiMessagesProvider value={{}}>
        <WorkspaceSettings api={workspaceApi(c)} workspace={workspace} userId="u1" labels={defaultLabels} onChanged={onChanged} />
      </UiMessagesProvider>,
    );
    return { c, onChanged };
  }
  it("keeps the reset button off until RESET is typed, then calls the server", async () => {
    const { c, onChanged } = show(personal);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reset data" }));
    const confirm = screen.getByRole("button", { name: "Reset everything" });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByLabelText("Type RESET to confirm"), "reset");
    expect(confirm).toBeDisabled();
    await user.clear(screen.getByLabelText("Type RESET to confirm"));
    await user.type(screen.getByLabelText("Type RESET to confirm"), "RESET");
    await user.click(confirm);
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("reset"));
    expect(c.calls).toContainEqual(["POST", "/api/workspaces/p1/reset", { confirm: "RESET" }]);
  });
  it("offers no reset to a family workspace", () => {
    show({ id: "f1", kind: "family", name: "Home", role: "owner", memberCount: 2 });
    expect(screen.queryByRole("button", { name: "Reset data" })).toBeNull();
  });
});

describe("defaultWorkspace", () => {
  const list = [
    { id: "f", kind: "family" as const, name: "Home", role: "owner" as const, memberCount: 2 },
    { id: "p", kind: "personal" as const, name: "", role: "owner" as const, memberCount: 1 },
  ];
  it("prefers the last used workspace that is still the user's, then the personal one", () => {
    expect(defaultWorkspace(list, "f")?.id).toBe("f");
    expect(defaultWorkspace(list, "gone")?.id).toBe("p");
    expect(defaultWorkspace([], "x")).toBeUndefined();
  });
});

function Probe() {
  const w = useWorkspace();
  return (
    <div>
      <span data-testid="active">{w.active?.id ?? "none"}</span>
      <span data-testid="count">{w.workspaces.length}</span>
      <button onClick={() => w.select("f")}>go</button>
    </div>
  );
}

describe("WorkspaceProvider", () => {
  it("says which workspace the URL names and remembers the choice per user", async () => {
    const c = client(() => ({
      workspaces: [
        { id: "p", kind: "WORKSPACE_KIND_PERSONAL", role: "WORKSPACE_ROLE_OWNER" },
        { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_OWNER" },
      ],
    }));
    const onSwitch = vi.fn();
    render(
      <WorkspaceProvider api={workspaceApi(c)} userId="u1" activeId="p" onSwitch={onSwitch}>
        <Probe />
      </WorkspaceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("2"));
    expect(screen.getByTestId("active").textContent).toBe("p");
    await userEvent.setup().click(screen.getByText("go"));
    expect(onSwitch).toHaveBeenCalledWith("f");
    expect(window.localStorage.getItem("workspace:last:u1")).toBe("f");
  });
  it("has no active workspace when the id is not the user's", async () => {
    const c = client(() => ({ workspaces: [{ id: "p", kind: "WORKSPACE_KIND_PERSONAL" }] }));
    render(
      <WorkspaceProvider api={workspaceApi(c)} userId="u1" activeId="someone-elses" onSwitch={() => undefined}>
        <Probe />
      </WorkspaceProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("1"));
    expect(screen.getByTestId("active").textContent).toBe("none");
  });
});

const family = (role: "owner" | "admin" | "member") => ({ id: "f", kind: "family" as const, name: "Home", role, memberCount: 2 });
const settingsClient = () =>
  client((method, path) => {
    if (path.endsWith("/members"))
      return {
        members: [
          { userId: "u1", email: "me@x.co", role: "WORKSPACE_ROLE_OWNER" },
          { userId: "u2", email: "kid@x.co", displayName: "Kid", role: "WORKSPACE_ROLE_MEMBER" },
        ],
      };
    if (path.endsWith("/invites") && method === "GET") return { invites: [{ id: "i1", role: "WORKSPACE_ROLE_MEMBER", email: "new@x.co", status: "INVITE_STATUS_PENDING" }] };
    if (path.endsWith("/invites") && method === "POST") return { invite: { id: "i2", role: "WORKSPACE_ROLE_MEMBER", status: "INVITE_STATUS_PENDING" }, link: "https://money/join/secret" };
    return {};
  });
const wrap = (ui: React.ReactNode) => <UiMessagesProvider value={{}}>{ui}</UiMessagesProvider>;

describe("WorkspaceSettings", () => {
  it("lets an owner see members and invitations and create a link that is shown once", async () => {
    const c = settingsClient();
    render(wrap(<WorkspaceSettings api={workspaceApi(c)} workspace={family("owner")} userId="u1" labels={defaultLabels} onChanged={() => undefined} />));
    expect(await screen.findByText("Kid")).toBeTruthy();
    expect(await screen.findByText("new@x.co")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Create invitation" }));
    const link = (await screen.findByLabelText("Invitation link")) as HTMLInputElement;
    expect(link.value).toBe("https://money/join/secret");
    expect(c.calls.some(([m, p, b]) => m === "POST" && p === "/api/workspaces/f/invites" && JSON.stringify(b) === JSON.stringify({ role: "WORKSPACE_ROLE_MEMBER" }))).toBe(true);
  });
  it("offers a plain member neither invitations nor member management", async () => {
    const c = settingsClient();
    render(wrap(<WorkspaceSettings api={workspaceApi(c)} workspace={family("member")} userId="u2" labels={defaultLabels} onChanged={() => undefined} />));
    expect(await screen.findByText("Kid")).toBeTruthy();
    expect(screen.queryByText("Invite someone")).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete workspace" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave workspace" })).toBeTruthy();
    expect(c.calls.some(([, p]) => p.endsWith("/invites"))).toBe(false);
  });
  it("only the owner invites an admin, and an admin removes members only", async () => {
    render(wrap(<WorkspaceSettings api={workspaceApi(settingsClient())} workspace={family("admin")} userId="u3" labels={defaultLabels} onChanged={() => undefined} />));
    await screen.findByText("Kid");
    const row = screen.getByText("Kid").closest("tr")!;
    expect(within(row).getByRole("button", { name: /Remove/ })).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /Make owner/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Role" }));
    expect(screen.queryByRole("option", { name: "Admin" })).toBeNull();
  });
  it("says a personal workspace cannot be shared", () => {
    render(wrap(<WorkspaceSettings api={workspaceApi(settingsClient())} workspace={{ id: "p", kind: "personal", name: "", role: "owner", memberCount: 1 }} userId="u1" labels={defaultLabels} onChanged={() => undefined} />));
    expect(screen.getByText(/cannot be shared/)).toBeTruthy();
  });
});

describe("JoinWorkspace", () => {
  it("accepts the invitation and offers to open the workspace", async () => {
    const onJoined = vi.fn();
    const c = client(() => ({ workspace: { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_MEMBER" } }));
    render(wrap(<JoinWorkspace api={workspaceApi(c)} token="tok" labels={defaultLabels} onJoined={onJoined} />));
    expect(await screen.findByText("You joined Home.")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Open workspace" }));
    expect(onJoined).toHaveBeenCalledWith(expect.objectContaining({ id: "f" }));
  });
  it("sends one request for the link even when the effect runs twice (StrictMode)", async () => {
    const c = client(() => ({ workspace: { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_MEMBER" } }));
    render(
      wrap(
        <StrictMode>
          <JoinWorkspace api={workspaceApi(c)} token="tok" labels={defaultLabels} onJoined={() => undefined} />
        </StrictMode>,
      ),
    );
    expect(await screen.findByText("You joined Home.")).toBeTruthy();
    expect(c.calls.filter(([, p]) => p === "/api/workspace-invites/accept")).toHaveLength(1);
  });
  it("gives the same message for every failure", async () => {
    const c = client(() => {
      throw new Error("not found");
    });
    render(wrap(<JoinWorkspace api={workspaceApi(c)} token="bad" labels={defaultLabels} onJoined={() => undefined} />));
    expect(await screen.findByRole("alert")).toHaveTextContent("not available for your account");
  });
});

describe("CreateFamilyDialog", () => {
  it("creates a family with the name typed", async () => {
    const onCreated = vi.fn();
    const c = client(() => ({ workspace: { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_OWNER" } }));
    render(wrap(<CreateFamilyDialog api={workspaceApi(c)} labels={defaultLabels} open onClose={() => undefined} onCreated={onCreated} />));
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Name"), "Home");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(c.calls[0]).toEqual(["POST", "/api/workspaces", { name: "Home" }]);
  });
});

const two = () =>
  client((method, path) => {
    if (path === "/api/workspaces" && method === "GET")
      return {
        workspaces: [
          { id: "p", kind: "WORKSPACE_KIND_PERSONAL", role: "WORKSPACE_ROLE_OWNER" },
          { id: "f", kind: "WORKSPACE_KIND_FAMILY", name: "Home", role: "WORKSPACE_ROLE_OWNER" },
        ],
      };
    if (path === "/api/workspaces" && method === "POST") return { workspace: { id: "n", kind: "WORKSPACE_KIND_FAMILY", name: "Trip", role: "WORKSPACE_ROLE_OWNER" } };
    return { members: [], invites: [] };
  });

describe("WorkspaceSidebarSwitch", () => {
  it("lists the workspaces, switches and creates a family", async () => {
    const onSwitch = vi.fn();
    const c = two();
    const api = workspaceApi(c);
    render(
      wrap(
        <WorkspaceProvider api={api} userId="u1" activeId="p" onSwitch={onSwitch}>
          <WorkspaceSidebarSwitch api={api} labels={defaultLabels} />
        </WorkspaceProvider>,
      ),
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Switch workspace: Personal" }));
    await user.click(await screen.findByTestId("workspace-f"));
    expect(onSwitch).toHaveBeenCalledWith("f");
    await user.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await user.click(await screen.findByText("New family"));
    await user.type(screen.getByLabelText("Name"), "Trip");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("n"));
  });
});

describe("WorkspacePage", () => {
  it("titles the page with the workspace and, once the user left, goes to the personal one", async () => {
    const onGone = vi.fn();
    const c = two();
    const api = workspaceApi(c);
    const home = { id: "f", kind: "family" as const, name: "Home", role: "member" as const, memberCount: 2 };
    render(
      wrap(
        <WorkspaceProvider api={api} userId="u1" activeId="f" onSwitch={() => undefined}>
          <WorkspacePage api={api} workspace={home} userId="u1" labels={defaultLabels} onGone={onGone} />
        </WorkspaceProvider>,
      ),
    );
    expect(screen.getByRole("heading", { name: "Home" })).toBeTruthy();
    const user = userEvent.setup();
    await waitFor(() => expect(c.calls.some(([, p]) => p === "/api/workspaces")).toBe(true));
    await user.click(await screen.findByRole("button", { name: "Leave workspace" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave workspace" }));
    await waitFor(() => expect(onGone).toHaveBeenCalledWith("p"));
    expect(window.localStorage.getItem("workspace:last:u1")).toBe("p");
  });
});

describe("landingWorkspace", () => {
  const list = [
    { id: "p", kind: "personal" },
    { id: "f", kind: "family" },
  ] as unknown as Parameters<typeof landingWorkspace>[0];
  it("opens the workspace the link names and remembers it", () => {
    window.localStorage.clear();
    expect(landingWorkspace(list, "u1", "?workspace=f")?.id).toBe("f");
    expect(window.localStorage.getItem("workspace:last:u1")).toBe("f");
  });
  it("ignores a workspace that is not the user's", () => {
    window.localStorage.clear();
    expect(landingWorkspace(list, "u1", "?workspace=zzz")?.id).toBe("p");
  });
});
