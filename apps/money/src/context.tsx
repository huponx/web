import { useAuth, useRealtime } from "@huponx/auth-client";
import { categoryName, formatCompactMoneyWithCurrency, formatMoney, MaskedValue, MoneyFormatProvider, MoneyKeyboardProvider, thisMonth, useLoad } from "@huponx/ui-kit";
import { workspaceApi } from "@huponx/workspace-client";
import type { Member, Workspace } from "@huponx/workspace-client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useFinance } from "./finance";
import { usePrivacy } from "./privacy";
import type { MoneyKeyboard } from "./privacy";
import type { Account, Category, FinanceApi } from "./finance";
import { todayIn } from "./lib/today";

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
  /** The kind the quick add opens on: the page may set it (the transactions list follows its Income / Expense / Transfer filter). */
  quickKind: "expense" | "income" | "transfer" | undefined;
  setQuickKind: (k: "expense" | "income" | "transfer" | undefined) => void;
  /** Formats an amount of a currency in the language of the app. */
  money: (minor: number, currency?: string) => string;
  /** The same amount written short ("805,8N ₫"), for a figure in a tight cell. */
  moneyCompact: (minor: number, currency?: string) => string;
  /** The balance of an account as words: an asset's balance; a card "owes X", or "credit X" when it is paid beyond its debt (never a negative amount). */
  balanceLabel: (a: Account) => string;
  /** `balanceLabel` as a node: hidden until tapped when the user hides their balances (for lists; a form dropdown needs the string). */
  balanceNode: (a: Account) => ReactNode;
  /** The user hides balances until tapped (a setting stored on the server). */
  hideBalances: boolean;
  /** Turns it on or off for the user; rejects when it could not be saved (the value is then back as it was). */
  setHideBalances: (on: boolean) => Promise<void>;
  /** The keyboard of the amount fields: numeric, or letters too to type 45k (a setting stored on the server). */
  moneyKeyboard: MoneyKeyboard;
  /** Changes it; rejects when it could not be saved (the value is then back as it was). */
  setMoneyKeyboard: (v: MoneyKeyboard) => Promise<void>;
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

/** A figure that reads `********` until tapped when the user hides their balances; as it is otherwise. */
export function Hidden({ children, className }: { children: ReactNode; className?: string }) {
  const { hideBalances } = useFinanceContext();
  const { t } = useTranslation();
  return (
    <MaskedValue masked={hideBalances} showLabel={t("privacy.show")} hideLabel={t("privacy.hide")} className={className}>
      {children}
    </MaskedValue>
  );
}

/** Loads the reference data of one workspace. It is keyed by the workspace, so nothing of another one stays on screen. */
export function FinanceProvider({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const { client, user, can } = useAuth();
  const { t, i18n } = useTranslation();
  const api = useFinance(workspace.id);
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const family = workspace.kind === "family";
  const privacy = usePrivacy(client);
  const data = useLoad(
    () => Promise.all([api.quickAdd(), api.accounts(true).then((r) => r.accounts), api.categories(true), family ? wsApi.members(workspace.id) : Promise.resolve<Member[]>([]), api.settings().then((s) => s.timezone)]),
    [api, wsApi, workspace.id, family],
  );
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => {
    data.reload();
    setTick((n) => n + 1);
  }, [data.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  // another device or member changed something: read it again
  useRealtime(`/api/finance/workspaces/${encodeURIComponent(workspace.id)}/events`, reload);
  // the month is only for the page that is open: leaving it and coming back shows the current month again
  const { pathname } = useLocation();
  const [month, setMonth] = useState(thisMonth);
  const [quickKind, setQuickKind] = useState<FinanceContextValue["quickKind"]>();
  useEffect(() => setMonth(thisMonth()), [pathname, workspace.id]);
  const lang = i18n.resolvedLanguage ?? "en";
  const [quick, accounts, rawCategories, members, timezone] = data.data ?? [undefined, undefined, undefined, undefined, undefined];
  // a category is shown in the language of the app: a name given for it, else the built-in translation, else the stored name
  const named = useCallback(
    (c: Category): Category => ({
      ...c,
      name: categoryName(c, lang),
    }),
    [lang],
  );
  const categories = useMemo(() => rawCategories?.map(named), [rawCategories, named]);
  const namedQuick = useMemo(() => quick && { ...quick, expense: quick.expense.map(named), income: quick.income.map(named) }, [quick, named]);
  const value = useMemo<FinanceContextValue | undefined>(() => {
    if (!privacy.ready || !namedQuick || !accounts || !categories || !members || !timezone) return undefined;
    const memberName = (id: string) => {
      const m = members.find((x) => x.userId === id);
      return m ? m.displayName || m.email : id === user?.sub ? t("common.you") : t("common.someone");
    };
    const balanceLabel = (a: Account) =>
      !a.liability ? formatMoney(a.balance, a.currency, lang) : a.balance < 0 ? t("accounts.credit", { amount: formatMoney(-a.balance, a.currency, lang) }) : t("accounts.owed", { amount: formatMoney(a.balance, a.currency, lang) });
    return {
      workspace,
      api,
      userId: user?.sub ?? "",
      currency: namedQuick.currency,
      accounts,
      categories,
      members,
      quick: namedQuick,
      reload,
      tick,
      month,
      setMonth,
      quickKind,
      setQuickKind,
      money: (minor, currency) => formatMoney(minor, currency ?? namedQuick.currency, lang),
      moneyCompact: (minor, currency) => formatCompactMoneyWithCurrency(minor, currency ?? namedQuick.currency, lang),
      balanceLabel,
      balanceNode: (a) => <Hidden>{balanceLabel(a)}</Hidden>,
      hideBalances: privacy.hideBalances,
      setHideBalances: privacy.setHideBalances,
      moneyKeyboard: privacy.moneyKeyboard,
      setMoneyKeyboard: privacy.setMoneyKeyboard,
      memberName,
      categoryName: (id) => categories.find((c) => c.id === id)?.name ?? "—",
      categoryOf: (id) => categories.find((c) => c.id === id),
      accountName: (id) => accounts.find((a) => a.id === id)?.name ?? t("common.privateAccount"),
      canWrite: can("POST /api/finance/workspaces/{workspace_id}/transactions"),
      manager: workspace.role === "owner" || workspace.role === "admin",
      family,
      today: () => todayIn(timezone),
    };
  }, [
    privacy.ready,
    privacy.hideBalances,
    privacy.setHideBalances,
    privacy.moneyKeyboard,
    privacy.setMoneyKeyboard,
    namedQuick,
    accounts,
    categories,
    members,
    timezone,
    workspace,
    api,
    user?.sub,
    reload,
    tick,
    month,
    setMonth,
    quickKind,
    lang,
    t,
    can,
    family,
  ]);
  if (!value) return null;
  return (
    <Context.Provider value={value}>
      <MoneyFormatProvider locale={lang} currency={value.currency}>
        <MoneyKeyboardProvider value={value.moneyKeyboard}>{children}</MoneyKeyboardProvider>
      </MoneyFormatProvider>
    </Context.Provider>
  );
}

export function useFinanceContext(): FinanceContextValue {
  const v = useContext(Context);
  if (!v) throw new Error("useFinanceContext needs a FinanceProvider");
  return v;
}
