import type { AuthClient } from "@huponx/auth-client";
import { useAuth } from "@huponx/auth-client";
import { useMemo } from "react";

// The calls of the Money settings page: how many workspaces a user may be in (workspace service). protojson: camelCase.

export interface WorkspaceLimits {
  /** The limit set for everybody; 0 when none is set. */
  maxFamilies: number;
  /** What applies while none is set (the start-up setting). */
  defaultMaxFamilies: number;
  effectiveMaxFamilies: number;
}

/** A system category as the administrator sees it: shared by every workspace. */
export interface SystemCategory {
  id: string;
  key: string;
  kind: "income" | "expense";
  name: string;
  icon: string;
  colour: string;
  names: Record<string, string>;
  position: number;
  protected: boolean;
  archived: boolean;
  version: number;
}

interface WireSystemCategory {
  id: string;
  key: string;
  kind?: string;
  name?: string;
  icon?: string;
  colour?: string;
  names?: Record<string, string>;
  position?: number;
  protected?: boolean;
  archived?: boolean;
  version?: string | number;
}

const toSystem = (c: WireSystemCategory): SystemCategory => ({
  id: c.id,
  key: c.key,
  kind: c.kind === "CATEGORY_KIND_INCOME" ? "income" : "expense",
  name: c.name ?? "",
  icon: c.icon ?? "",
  colour: c.colour ?? "",
  names: c.names ?? {},
  position: c.position ?? 0,
  protected: !!c.protected,
  archived: !!c.archived,
  version: Number(c.version ?? 1),
});

export interface UserLimit {
  userId: string;
  email: string;
  name: string;
  /** The limit of this user; 0 when none. */
  maxFamilies: number;
  used: number;
}

interface WireLimits {
  maxFamilies?: number;
  defaultMaxFamilies?: number;
  effectiveMaxFamilies?: number;
}

interface WireUserLimit {
  userId: string;
  email?: string;
  name?: string;
  maxFamilies?: number;
  used?: number;
}

const toLimits = (r: WireLimits): WorkspaceLimits => ({ maxFamilies: r.maxFamilies ?? 0, defaultMaxFamilies: r.defaultMaxFamilies ?? 0, effectiveMaxFamilies: r.effectiveMaxFamilies ?? 0 });
const toUser = (l: WireUserLimit): UserLimit => ({ userId: l.userId, email: l.email ?? "", name: l.name ?? "", maxFamilies: l.maxFamilies ?? 0, used: l.used ?? 0 });

export function moneyApi(c: AuthClient) {
  const e = encodeURIComponent;
  return {
    limits: () => c.api<WireLimits>("GET", "/api/workspace-limits").then(toLimits),
    setLimits: (maxFamilies: number) => c.api<WireLimits>("PUT", "/api/workspace-limits", { maxFamilies }).then(toLimits),
    /** Every user with a limit of their own (a few pages at most: there are few exceptions). */
    userLimits: async (): Promise<UserLimit[]> => {
      const out: UserLimit[] = [];
      let token = "";
      for (let i = 0; i < 10; i++) {
        const r = await c.api<{ limits?: WireUserLimit[]; nextPageToken?: string }>("GET", `/api/workspace-limits/users?page_size=200${token ? `&page_token=${e(token)}` : ""}`);
        out.push(...(r.limits ?? []).map(toUser));
        token = r.nextPageToken ?? "";
        if (!token) break;
      }
      return out;
    },
    systemCategories: () => c.api<{ categories?: WireSystemCategory[] }>("GET", "/api/finance/system-categories").then((r) => (r.categories ?? []).map(toSystem)),
    /** `version` 0 creates; otherwise the version being changed. */
    saveSystemCategory: (x: Pick<SystemCategory, "key" | "kind" | "name" | "icon" | "colour" | "names" | "position"> & { version: number }) =>
      c
        .api<{ category: WireSystemCategory }>("PUT", `/api/finance/system-categories/${e(x.key)}`, {
          kind: x.kind === "income" ? "CATEGORY_KIND_INCOME" : "CATEGORY_KIND_EXPENSE",
          name: x.name,
          icon: x.icon,
          colour: x.colour,
          names: x.names,
          position: x.position,
          expectedVersion: x.version ? String(x.version) : undefined,
        })
        .then((r) => toSystem(r.category)),
    archiveSystemCategory: (key: string) => c.api<unknown>("POST", `/api/finance/system-categories/${e(key)}/archive`, {}),
    restoreSystemCategory: (key: string) => c.api<unknown>("POST", `/api/finance/system-categories/${e(key)}/restore`, {}),
    /** The limit of one user: their own (0: none), what they use, and the limit in effect. */
    userLimit: (userId: string) =>
      c.api<{ limit?: WireUserLimit; effectiveMaxFamilies?: number }>("GET", `/api/workspace-limits/users/${e(userId)}`).then((r) => ({
        limit: toUser(r.limit ?? { userId }),
        effective: r.effectiveMaxFamilies ?? 0,
      })),
    setUserLimit: (userId: string, maxFamilies: number) => c.api<unknown>("PUT", `/api/workspace-limits/users/${e(userId)}`, { maxFamilies }),
  };
}

export type MoneyApi = ReturnType<typeof moneyApi>;

export function useMoney(): MoneyApi {
  const { client } = useAuth();
  return useMemo(() => moneyApi(client), [client]);
}
