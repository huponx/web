import { useAuth } from "@huponx/auth-client";
import type { AuthClient } from "@huponx/auth-client";
import type { SessionItem } from "@huponx/ui-kit";
import { thisMonth } from "@huponx/ui-kit";
import { useMemo } from "react";
import { mergeReviewSummaries, parseReviewSummary } from "./lib/review";
import type { ReviewSummary } from "./lib/review";

/** The account of the signed in user, as GetMe answers it. */
export interface Account {
  id: string;
  email: string;
  name: string;
  locale: string;
  roles: string[];
  /** light, dark or system; absent until the user chose one. */
  theme?: string;
  /** The picture as a data URI. */
  avatar?: string;
}

/** GetMyMFA: protobuf JSON leaves a false or zero field out. */
export interface MyMfa {
  enabled?: boolean;
  /** MFA is required for the account, so it cannot be turned off. */
  forced?: boolean;
  recoveryCodesLeft?: number;
}

/** A passkey as ListMyPasskeys answers it (protobuf JSON: int64 as a string of Unix seconds, false and 0 left out). */
export interface MyPasskey {
  id: string;
  name: string;
  createdAt?: string;
  lastUsedAt?: string;
  synced?: boolean;
}

/** An SSO session as ListMySessions answers it. */
export type MySession = SessionItem;

/** An encoded picture ready to store: base64 of the bytes and the media type. */
export interface AvatarImage {
  image: string;
  mime_type: string;
}

/** The calls of the portal. All of them are "me" routes of the gateway: a signed in user, no permission. */
export function identityApi(c: AuthClient) {
  return {
    getMe: () => c.api<{ user: Account }>("GET", "/api/me").then((r) => r.user),
    updateMe: (u: { name?: string; locale?: string; theme?: string }) => c.api<{ user: Account }>("PUT", "/api/me", u).then((r) => r.user),
    /** Stores the picture; without one the picture is removed. */
    setMyAvatar: (a?: AvatarImage) => c.api<unknown>("PUT", "/api/me/avatar", a ?? {}),
    /** The own multi-factor authentication: the status, or the QR code and key of the pending enrollment. */
    getMyMfa: () => c.api<MyMfa>("GET", "/api/me/mfa"),
    /** Starts the setup: the QR code and the key of the pending enrollment. */
    beginMyMfa: () => c.api<{ qr?: string; secret?: string }>("POST", "/api/me/mfa/setup", {}),
    confirmMyMfa: (code: string) => c.api<{ recoveryCodes?: string[] }>("POST", "/api/me/mfa", { code }),
    /** Replaces the recovery codes (the old ones stop working) after the password and a code of the authenticator app. */
    regenerateMyRecoveryCodes: (password: string, code: string) => c.api<{ recoveryCodes?: string[] }>("POST", "/api/me/mfa/recovery-codes", { password, code }),
    disableMyMfa: (password: string, code: string) => c.api<unknown>("POST", "/api/me/mfa/disable", { password, code }),
    /** The own passkeys; a 404 with the reason passkeys_off when the server has them turned off. */
    listMyPasskeys: () => c.api<{ passkeys?: MyPasskey[]; max?: number }>("GET", "/api/me/passkeys"),
    /** Checks the password; the options (a JSON string) are for navigator.credentials.create. */
    beginMyPasskey: (password: string) => c.api<{ ceremonyId?: string; optionsJson?: string }>("POST", "/api/me/passkeys/begin", { password }),
    finishMyPasskey: (ceremonyId: string, credential: unknown, name: string) =>
      c.api<{ passkey?: MyPasskey }>("POST", "/api/me/passkeys", { ceremony_id: ceremonyId, credential_json: JSON.stringify(credential), name }),
    renameMyPasskey: (id: string, name: string) => c.api<unknown>("PUT", `/api/me/passkeys/${encodeURIComponent(id)}`, { name }),
    deleteMyPasskey: (id: string, password: string) => c.api<unknown>("DELETE", `/api/me/passkeys/${encodeURIComponent(id)}`, { password }),
    /** The own sessions (browsers and devices), newest first; the one of this token has `current`. */
    listMySessions: () => c.api<{ sessions?: MySession[] }>("GET", "/api/me/sessions"),
    /** Ends one session; ending the current one is a sign out. A 404 session_not_found for an unknown id or one of another user. */
    revokeMySession: (id: string) => c.api<unknown>("DELETE", `/api/me/sessions/${encodeURIComponent(id)}`),
    /** Ends every session but the current one. */
    revokeMyOtherSessions: () => c.api<{ revoked?: number }>("POST", "/api/me/sessions/revoke-others", {}),
    /** The own settings of one application (identity_user_settings): the stored JSON object, `{}` when there is none. */
    getMySettings: (app: string): Promise<Record<string, unknown>> =>
      c.api<{ settingsJson?: string; settings_json?: string }>("GET", `/api/me/settings?app=${encodeURIComponent(app)}`).then((r) => {
        try {
          const v: unknown = JSON.parse(r.settingsJson ?? r.settings_json ?? "{}");
          return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
        } catch {
          return {};
        }
      }),
    /** Replaces the whole object of the application. */
    putMySettings: (app: string, settings: Record<string, unknown>) => c.api<unknown>("PUT", "/api/me/settings", { app, settings_json: JSON.stringify(settings) }),
    /** Ends every session of the user when it works: the user signs in again. */
    changePassword: (currentPassword: string, newPassword: string) =>
      c.api<unknown>("POST", "/api/me/password", { current_password: currentPassword, new_password: newPassword }),
  };
}

export type IdentityApi = ReturnType<typeof identityApi>;

/** The calls bound to the signed in client; stable between renders so it can be a dependency. */
export function useIdentity(): IdentityApi {
  const { client } = useAuth();
  return useMemo(() => identityApi(client), [client]);
}

/** The calls of the portal to Dict; the gateway checks `dictionary:word:read`. */
export function dictionaryApi(c: AuthClient) {
  return {
    /**
     * The counts of the review queues of every group of the registry added up; `limit=1` keeps each answer small (it
     * still carries one card, which is dropped).
     */
    review: async (): Promise<ReviewSummary> => {
      const { groups } = await c.api<{ groups?: { id: string }[] }>("GET", "/api/dictionary/dictionaries");
      const parts = await Promise.all(
        (groups ?? []).map((g) =>
          c.api<Record<string, unknown>>("GET", `/api/dictionary/review?group=${encodeURIComponent(g.id)}&limit=1`).then(parseReviewSummary),
        ),
      );
      return mergeReviewSummaries(parts);
    },
  };
}

export type DictionaryApi = ReturnType<typeof dictionaryApi>;

export function useDictionary(): DictionaryApi {
  const { client } = useAuth();
  return useMemo(() => dictionaryApi(client), [client]);
}

/** A workspace of the user, as the portal needs it for the Money panel. */
export interface FinanceWorkspace {
  id: string;
  kind: "personal" | "family";
  /** Empty for a personal workspace. */
  name: string;
}

/** What the Money panel shows: the numbers of the dashboard of one workspace, in its currency. */
export interface FinanceSummary {
  currency: string;
  netWorth: number;
  expense: number;
  /** Only when the workspace has a budget for the month. */
  budget?: { amount: number; spent: number };
  overdueDebts: number;
}

export interface QuickCategory {
  id: string;
  name: string;
  names: Record<string, string>;
  icon: string;
  colour: string;
  systemKey: string;
}

export interface QuickAccount {
  id: string;
  name: string;
  currency: string;
  liability: boolean;
  /** Balance of an asset, amount owed of a card (minor units). */
  balance: number;
  lastUsed: boolean;
}

/** What the quick add needs of a workspace: the categories and the accounts the user may write to. */
export interface QuickAdd {
  expense: QuickCategory[];
  income: QuickCategory[];
  accounts: QuickAccount[];
  currency: string;
}

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// protojson: an int64 is a string and a zero is left out
const num = (v: unknown): number => (v === undefined || v === null || v === "" ? 0 : Number(v));
const amountIn = (list: Raw[] | undefined, currency: string): number => num((list ?? []).find((m) => m.currency === currency)?.amountMinor);
const category = (c: Raw): QuickCategory => ({ id: c.id ?? "", name: c.name ?? "", names: c.names ?? {}, icon: c.icon ?? "", colour: c.colour ?? "", systemKey: c.systemKey ?? "" });

const base = (ws: string) => `/api/finance/workspaces/${encodeURIComponent(ws)}`;

/**
 * The calls of the portal to Money. The portal is on another origin than Money, so it cannot read the last workspace of the
 * user there: the panel lists the workspaces and keeps the choice itself. The gateway checks `finance:ledger:read` (and
 * `finance:ledger:write` for the quick add).
 */
export function financeApi(c: AuthClient) {
  return {
    workspaces: async (): Promise<FinanceWorkspace[]> => {
      const { workspaces } = await c.api<{ workspaces?: Raw[] }>("GET", "/api/workspaces");
      return (workspaces ?? [])
        .filter((w) => w.id)
        .map((w) => ({ id: String(w.id), kind: w.kind === "WORKSPACE_KIND_FAMILY" ? "family" : "personal", name: String(w.name ?? "") }) as FinanceWorkspace)
        // personal first, then the families in the order the server gives
        .sort((a, b) => Number(b.kind === "personal") - Number(a.kind === "personal"));
    },
    summary: async (ws: string): Promise<FinanceSummary> => {
      const r = await c.api<Raw>("GET", `${base(ws)}/dashboard?month=${thisMonth()}`);
      const currency = String(r.currency ?? "VND");
      const b = r.workspaceBudget as Raw | undefined;
      return {
        currency,
        netWorth: amountIn(r.netWorth, currency),
        expense: amountIn(r.expense, currency),
        budget: b?.hasBudget ? { amount: num(b.budgetMinor), spent: num(b.spentMinor) } : undefined,
        overdueDebts: num(r.overdueDebts),
      };
    },
    quickAdd: (ws: string): Promise<QuickAdd> =>
      c.api<Raw>("GET", `${base(ws)}/quick-add`).then((r) => ({
        expense: ((r.expenseCategories ?? []) as Raw[]).map(category),
        income: ((r.incomeCategories ?? []) as Raw[]).map(category),
        accounts: ((r.accounts ?? []) as Raw[]).map((a) => ({
          id: a.account?.id ?? "",
          name: a.account?.name ?? "",
          currency: a.account?.currency ?? "VND",
          liability: !!a.account?.liability,
          balance: num(a.account?.balanceMinor),
          lastUsed: !!a.lastUsed,
        })),
        currency: String(r.currency ?? "VND"),
      })),
    /** One expense or income with one category; `key` makes a retry write once. */
    createTransaction: (ws: string, t: { key: string; type: "income" | "expense"; accountId: string; amount: number; date: string; note: string; categoryId: string }) =>
      c.api<unknown>("POST", `${base(ws)}/transactions`, {
        idempotencyKey: t.key,
        type: `TRANSACTION_TYPE_${t.type.toUpperCase()}`,
        accountId: t.accountId,
        amountMinor: String(t.amount),
        occurredOn: t.date,
        note: t.note,
        splits: [{ categoryId: t.categoryId, amountMinor: String(t.amount) }],
      }),
  };
}

export type FinanceApi = ReturnType<typeof financeApi>;

export function useFinance(): FinanceApi {
  const { client } = useAuth();
  return useMemo(() => financeApi(client), [client]);
}
