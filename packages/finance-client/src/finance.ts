// The read side of the finance calls of the gateway (protojson: camelCase, int64 as a string, enums by name). Amounts are minor
// units of the currency of their account. The app supplies the client (its fetch and base), nothing is imported from an app.

/** What the calls need of a client: `AuthClient` of auth-client fits. */
export interface FinanceHttp {
  api<T = unknown>(method: string, path: string, body?: unknown): Promise<T>;
}

export type AccountType = "cash" | "bank" | "ewallet" | "savings" | "other" | "credit_card";
export type Visibility = "shared" | "private" | "restricted";
export type CategoryKind = "income" | "expense";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  liability: boolean;
  currency: string;
  /** Balance of an asset, amount owed of a card. */
  balance: number;
  opening: number;
  creditLimit: number;
  visibility: Visibility;
  includeInOverview: boolean;
  ownerUserId: string;
  archived: boolean;
  canWrite: boolean;
  canManage: boolean;
  version: string;
  /** What the savings goals hold on the account (an asset only; the total, no goal names) and what is left of the balance: it can be negative (an underfunded goal). */
  allocated: number;
  available: number;
  /** A card only: the day of the month the payment is due (1..31, 0 = not set), and whether a due date on a day off moves to the next working day. */
  paymentDueDay: number;
  paymentDueNextBusinessDay: boolean;
  /** A card with a payment due day: the day its statement closes (0 = not set) and how many days the bank closes it earlier (-) or later (+), -7..7. */
  statementDay: number;
  statementOffsetDays: number;
}

export interface Category {
  id: string;
  kind: CategoryKind;
  /** The name to show: set by the context with `categoryName` (the language of the app); until then the stored one. */
  name: string;
  /** The name as stored: the default and the fallback. */
  defaultName: string;
  /** Stable key of a system category (shared by every workspace); empty for a category of the workspace. */
  systemKey: string;
  /** Names per language written by users; for a system category the ones this workspace gave it. */
  names: Record<string, string>;
  /** The names the administrator gave a system category. */
  systemNames: Record<string, string>;
  /** A system category the server needs (transfer fee, loan interest...): it cannot be hidden or merged. */
  protected: boolean;
  icon: string;
  colour: string;
  archived: boolean;
  version: string;
}

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const num = (v: unknown): number => (v === undefined || v === null || v === "" ? 0 : Number(v));
const lower = (v: unknown, prefix: string): string =>
  String(v ?? "")
    .replace(prefix, "")
    .toLowerCase();

export const account = (a: Raw): Account => ({
  id: a.id ?? "",
  name: a.name ?? "",
  type: lower(a.type, "ACCOUNT_TYPE_") as AccountType,
  liability: !!a.liability,
  currency: a.currency ?? "VND",
  balance: num(a.balanceMinor),
  opening: num(a.openingBalanceMinor),
  creditLimit: num(a.creditLimitMinor),
  visibility: lower(a.visibility, "ACCOUNT_VISIBILITY_") as Visibility,
  includeInOverview: !!a.includeInOverview,
  ownerUserId: a.ownerUserId ?? "",
  archived: !!a.archived,
  canWrite: !!a.canWrite,
  canManage: !!a.canManage,
  version: String(a.version ?? "1"),
  allocated: num(a.allocatedMinor),
  available: num(a.availableMinor),
  paymentDueDay: num(a.paymentDueDay),
  paymentDueNextBusinessDay: !!a.paymentDueNextBusinessDay,
  statementDay: num(a.statementDay),
  statementOffsetDays: num(a.statementOffsetDays),
});
export const category = (c: Raw): Category => ({
  id: c.id ?? "",
  kind: lower(c.kind, "CATEGORY_KIND_") as CategoryKind,
  name: c.name ?? "",
  defaultName: c.name ?? "",
  systemKey: c.systemKey ?? "",
  names: c.names ?? {},
  systemNames: c.systemNames ?? {},
  protected: !!c.protected,
  icon: c.icon ?? "",
  colour: c.colour ?? "",
  archived: !!c.archived,
  version: String(c.version ?? "1"),
});

const base = (ws: string) => `/api/finance/workspaces/${encodeURIComponent(ws)}`;
// a query string has no bool: the gateway sends it as text, so a flag is the int32 1
const archivedQuery = (includeArchived: boolean) => (includeArchived ? "?includeArchived=1" : "");

/** The accounts of a workspace the caller can see. */
export const listAccounts = (client: FinanceHttp, workspaceId: string, includeArchived = false): Promise<Account[]> =>
  client.api<Raw>("GET", `${base(workspaceId)}/accounts${archivedQuery(includeArchived)}`).then((r) => (r.accounts ?? []).map(account) as Account[]);

/** The categories of a workspace. */
export const listCategories = (client: FinanceHttp, workspaceId: string, includeArchived = false): Promise<Category[]> =>
  client.api<Raw>("GET", `${base(workspaceId)}/categories${archivedQuery(includeArchived)}`).then((r) => (r.categories ?? []).map(category) as Category[]);
