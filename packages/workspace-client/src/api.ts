import type { AuthClient } from "@huponx/auth-client";

// The workspace calls of the gateway (protojson: camelCase, enums by name, int64 as a string).

export type Kind = "personal" | "family";
export type Role = "owner" | "admin" | "member";
export type InviteStatus = "pending" | "accepted" | "revoked" | "expired";

export interface Workspace {
  id: string;
  kind: Kind;
  /** Empty for the personal workspace: the app names it in the language of the user. */
  name: string;
  role: Role;
  memberCount: number;
}

export interface Member {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
}

export interface Invite {
  id: string;
  role: Role;
  /** Empty: a link anyone signed in can accept. */
  email: string;
  status: InviteStatus;
  expiresAt?: string;
}

const kindOf = (v?: string): Kind => (v === "WORKSPACE_KIND_FAMILY" ? "family" : "personal");
const roleOf = (v?: string): Role => (v === "WORKSPACE_ROLE_OWNER" ? "owner" : v === "WORKSPACE_ROLE_ADMIN" ? "admin" : "member");
const roleEnum = (r: Role) => `WORKSPACE_ROLE_${r.toUpperCase()}`;
const statusOf = (v?: string): InviteStatus => {
  switch (v) {
    case "INVITE_STATUS_ACCEPTED":
      return "accepted";
    case "INVITE_STATUS_REVOKED":
      return "revoked";
    case "INVITE_STATUS_EXPIRED":
      return "expired";
    default:
      return "pending";
  }
};

interface RawWorkspace {
  id?: string;
  kind?: string;
  name?: string;
  role?: string;
  memberCount?: number;
}
const workspace = (w: RawWorkspace): Workspace => ({ id: w.id ?? "", kind: kindOf(w.kind), name: w.name ?? "", role: roleOf(w.role), memberCount: w.memberCount ?? 0 });

interface RawInvite {
  id?: string;
  role?: string;
  email?: string;
  status?: string;
  expiresAt?: string;
}
const invite = (i: RawInvite): Invite => ({ id: i.id ?? "", role: roleOf(i.role), email: i.email ?? "", status: statusOf(i.status), expiresAt: i.expiresAt });

const enc = encodeURIComponent;

/** The calls of the workspace service through the gateway. */
export function workspaceApi(c: AuthClient) {
  return {
    list: () => c.api<{ workspaces?: RawWorkspace[] }>("GET", "/api/workspaces").then((r) => (r.workspaces ?? []).map(workspace)),
    create: (name: string) => c.api<{ workspace: RawWorkspace }>("POST", "/api/workspaces", { name }).then((r) => workspace(r.workspace)),
    rename: (id: string, name: string) => c.api<{ workspace: RawWorkspace }>("PUT", `/api/workspaces/${enc(id)}`, { name }).then((r) => workspace(r.workspace)),
    remove: (id: string) => c.api("DELETE", `/api/workspaces/${enc(id)}`),
    /** Clears the data of a personal workspace (owner only); `confirm` must be "RESET". */
    reset: (id: string, confirm: string) => c.api("POST", `/api/workspaces/${enc(id)}/reset`, { confirm }),
    leave: (id: string) => c.api("POST", `/api/workspaces/${enc(id)}/leave`, {}),
    members: (id: string) =>
      c
        .api<{ members?: { userId?: string; email?: string; displayName?: string; role?: string }[] }>("GET", `/api/workspaces/${enc(id)}/members`)
        .then((r) => (r.members ?? []).map((m): Member => ({ userId: m.userId ?? "", email: m.email ?? "", displayName: m.displayName ?? "", role: roleOf(m.role) }))),
    setRole: (id: string, userId: string, role: Exclude<Role, "owner">) => c.api("PUT", `/api/workspaces/${enc(id)}/members/${enc(userId)}/role`, { role: roleEnum(role) }),
    makeOwner: (id: string, userId: string) => c.api("POST", `/api/workspaces/${enc(id)}/members/${enc(userId)}/make-owner`, {}),
    removeMember: (id: string, userId: string) => c.api("DELETE", `/api/workspaces/${enc(id)}/members/${enc(userId)}`),
    invites: (id: string) => c.api<{ invites?: RawInvite[] }>("GET", `/api/workspaces/${enc(id)}/invites`).then((r) => (r.invites ?? []).map(invite)),
    /** The link comes back once; with an email it is also sent to it. */
    createInvite: (id: string, role: Exclude<Role, "owner">, email?: string) =>
      c.api<{ invite: RawInvite; link: string }>("POST", `/api/workspaces/${enc(id)}/invites`, { role: roleEnum(role), ...(email ? { email } : {}) }).then((r) => ({ invite: invite(r.invite), link: r.link })),
    revokeInvite: (id: string, inviteId: string) => c.api("DELETE", `/api/workspaces/${enc(id)}/invites/${enc(inviteId)}`),
    resendInvite: (id: string, inviteId: string) => c.api<{ invite: RawInvite; link: string }>("POST", `/api/workspaces/${enc(id)}/invites/${enc(inviteId)}/resend`, {}).then((r) => ({ invite: invite(r.invite), link: r.link })),
    acceptInvite: (token: string) => c.api<{ workspace: RawWorkspace }>("POST", "/api/workspace-invites/accept", { token }).then((r) => workspace(r.workspace)),
  };
}

export type WorkspaceApi = ReturnType<typeof workspaceApi>;
