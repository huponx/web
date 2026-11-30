import { useAuth } from "@huponx/auth-client";
import { formatMoney, MoneyFormatProvider, thisMonth, useLoad } from "@huponx/ui-kit";
import { workspaceApi } from "@huponx/workspace-client";
import type { Member, Workspace } from "@huponx/workspace-client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useFinance } from "./finance";
import type { Account, Category, FinanceApi } from "./finance";
import { categoryName } from "./lib/categoryName";
import { todayIn } from "./lib/today";
import { useRealtime } from "./realtime";

/** What every page of a workspace needs: its API, the reference data (accounts, categories, members) and the month. */
export interface FinanceContextValue {
  workspace: Workspace;
  api: FinanceApi;
  userId: string;
  /** The default currency of the workspace. */
  currency: string;
  accounts: Account[];
  categories: Category[];
  members: Member[];
  /** The accounts and categories in the order of the caller's own usage (the quick add). */
  quick: { expense: Category[]; income: Category[]; accounts: { account: Account; lastUsed: boolean }[]; lastPayer: string };
  /** Reads the reference data again and tells the pages to read theirs: they list `tick` in their dependencies. */
  reload: () => void;
  tick: number;
  month: string;
  setMonth: (m: string) => void;
  /** Formats an amount of a currency in the language of the app. */
  money: (minor: number, currency?: string) => string;
  /** The balance of an account as words: an asset's balance; a card "owes X", or "credit X" when it is paid beyond its debt (never a negative amount). */
  balanceLabel: (a: Account) => string;
  /** The name of a member (their name, else their email), or a fallback. */
  memberName: (userId: string) => string;
  categoryName: (id: string) => string;
  categoryOf: (id: string) => Category | undefined;
  accountName: (id: string) => string;
  canWrite: boolean;
  manager: boolean;
  family: boolean;
  /** Today as YYYY-MM-DD in the time zone of the workspace: a transaction dated after it is planned, one planned before it is overdue. */
  today: () => string;
}

const Context = createContext<FinanceContextValue | undefined>(undefined);

const monthKey = (ws: string) => `money:month:${ws}`;

function readMonth(ws: string): string {
  try {
    return window.localStorage.getItem(monthKey(ws)) || thisMonth();
  } catch {
    return thisMonth();
  }
}

/** Loads the reference data of one workspace. It is keyed by the workspace, so nothing of another one stays on screen. */
export function FinanceProvider({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const { client, user, can } = useAuth();
  const { t, i18n } = useTranslation();
  const api = useFinance(workspace.id);
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const family = workspace.kind === "family";
  const data = useLoad(
    () =>
      Promise.all([
        api.quickAdd(), api.accounts(true).then((r) => r.accounts), api.categories(true), family ? wsApi.members(workspace.id) : Promise.resolve<Member[]>([]),
        api.settings().then((s) => s.timezone),
      ]),
    [api, wsApi, workspace.id, family],
  );
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => {
    data.reload();
    setTick((n) => n + 1);
  }, [data.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  // another device or member changed something: read it again
  useRealtime(workspace.id, reload);
  const [month, setMonthState] = useState(() => readMonth(workspace.id));
  useEffect(() => setMonthState(readMonth(workspace.id)), [workspace.id]);
  const setMonth = useCallback(
    (m: string) => {
      setMonthState(m);
      try {
        window.localStorage.setItem(monthKey(workspace.id), m);
      } catch {
        // the month is then forgotten when the tab closes
      }
    },
    [workspace.id],
  );
  const lang = i18n.resolvedLanguage ?? "en";
  const [quick, accounts, rawCategories, members, timezone] = data.data ?? [undefined, undefined, undefined, undefined, undefined];
  // a category is shown in the language of the app: a name given for it, else the built-in translation, else the stored name
  const named = useCallback(
    (c: Category): Category => ({
      ...c,
      name: categoryName(c, lang, (key, lng) => (i18n.exists(`defaultCategories.${key}`, { lng }) ? i18n.t(`defaultCategories.${key}`, { lng }) : undefined)),
    }),
    [lang, i18n],
  );
  const categories = useMemo(() => rawCategories?.map(named), [rawCategories, named]);
  const namedQuick = useMemo(() => quick && { ...quick, expense: quick.expense.map(named), income: quick.income.map(named) }, [quick, named]);
  const value = useMemo<FinanceContextValue | undefined>(() => {
    if (!namedQuick || !accounts || !categories || !members || !timezone) return undefined;
    const memberName = (id: string) => {
      const m = members.find((x) => x.userId === id);
      return m ? m.displayName || m.email : id === user?.sub ? t("common.you") : t("common.someone");
    };
    return {
      workspace, api, userId: user?.sub ?? "", currency: namedQuick.currency, accounts, categories, members, quick: namedQuick, reload, tick, month, setMonth,
      money: (minor, currency) => formatMoney(minor, currency ?? namedQuick.currency, lang),
      balanceLabel: (a) =>
        !a.liability ? formatMoney(a.balance, a.currency, lang) : a.balance < 0 ? t("accounts.credit", { amount: formatMoney(-a.balance, a.currency, lang) }) : t("accounts.owed", { amount: formatMoney(a.balance, a.currency, lang) }),
      memberName,
      categoryName: (id) => categories.find((c) => c.id === id)?.name ?? "—",
      categoryOf: (id) => categories.find((c) => c.id === id),
      accountName: (id) => accounts.find((a) => a.id === id)?.name ?? t("common.privateAccount"),
      canWrite: can("POST /api/finance/workspaces/{workspace_id}/transactions"),
      manager: workspace.role === "owner" || workspace.role === "admin",
      family,
      today: () => todayIn(timezone),
    };
  }, [namedQuick, accounts, categories, members, timezone, workspace, api, user?.sub, reload, tick, month, setMonth, lang, t, can, family]);
  if (!value) return null;
  return (
    <Context.Provider value={value}>
      <MoneyFormatProvider locale={lang} currency={value.currency}>
        {children}
      </MoneyFormatProvider>
    </Context.Provider>
  );
}

export function useFinanceContext(): FinanceContextValue {
  const v = useContext(Context);
  if (!v) throw new Error("useFinanceContext needs a FinanceProvider");
  return v;
}
