import { useAuth, useRealtime } from "@huponx/auth-client";
import type { Account, Category } from "@huponx/finance-client";
import { categoryName, ErrorAlert, formatCompactMoneyWithCurrency, formatMoney, Loading, MoneyFormatProvider, thisMonth, todayIn, useLoad } from "@huponx/ui-kit";
import { workspaceApi } from "@huponx/workspace-client";
import type { Member, Workspace } from "@huponx/workspace-client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { ROUTES } from "./authz";
import { useBillApi } from "./billApi";
import type { BillApi } from "./billApi";

/** What every page of a workspace needs: its API, the reference data of Finance (accounts, categories), the members and the month. */
export interface BillContextValue {
  workspace: Workspace;
  api: BillApi;
  userId: string;
  /** The currency a new bill starts with: the one of the first account, else VND. */
  currency: string;
  /** The currencies to offer: the ones of the accounts, and the default. */
  currencies: string[];
  accounts: Account[];
  categories: Category[];
  members: Member[];
  timezone: string;
  /** Reads the reference data again and tells the pages to read theirs: they list `tick` in their dependencies. */
  reload: () => void;
  tick: number;
  month: string;
  setMonth: (m: string) => void;
  lang: string;
  money: (minor: number, currency?: string) => string;
  /** The same amount written short ("805,8N ₫"), for a figure in a tight cell. */
  moneyCompact: (minor: number, currency?: string) => string;
  memberName: (userId: string) => string;
  categoryName: (id: string) => string;
  categoryOf: (id: string) => Category | undefined;
  accountName: (id: string) => string;
  canWrite: boolean;
  canTemplate: boolean;
  manager: boolean;
  family: boolean;
  /** Today as YYYY-MM-DD in the time zone of the workspace. */
  today: () => string;
}

const Context = createContext<BillContextValue | undefined>(undefined);

export interface BillProviderProps {
  workspace: Workspace;
  children: ReactNode;
  /** Tests give a fake API and the members; the app builds them from the session. */
  api?: BillApi;
  members?: Member[];
}

/** Loads the reference data of one workspace. It is keyed by the workspace, so nothing of another one stays on screen. */
export function BillProvider({ workspace, children, api: given, members: givenMembers }: BillProviderProps) {
  const { client, user, can } = useAuth();
  const { t, i18n } = useTranslation();
  const own = useBillApi(workspace.id);
  const api = given ?? own;
  const wsApi = useMemo(() => workspaceApi(client), [client]);
  const family = workspace.kind === "family";
  const data = useLoad(
    () => Promise.all([api.accounts(), api.categories(), api.settings().then((s) => s.timezone), givenMembers ?? (family ? wsApi.members(workspace.id) : Promise.resolve<Member[]>([]))]),
    [api, wsApi, workspace.id, family, givenMembers],
  );
  const [tick, setTick] = useState(0);
  const reloadData = data.reload;
  const reload = useCallback(() => {
    reloadData();
    setTick((n) => n + 1);
  }, [reloadData]);
  // another device, member or job changed something: the stream says so (and the hook catches up when the tab is looked
  // at again or the network returns while it is down)
  useRealtime(`/api/billing/workspaces/${encodeURIComponent(workspace.id)}/events`, reload);
  // the month is only for the page that is open: leaving it and coming back shows the current month again
  const { pathname } = useLocation();
  const [month, setMonth] = useState(thisMonth);
  useEffect(() => setMonth(thisMonth()), [pathname, workspace.id]);
  const lang = i18n.resolvedLanguage ?? "en";
  const [accounts, rawCategories, timezone, members] = data.data ?? [undefined, undefined, undefined, undefined];
  const categories = useMemo(() => rawCategories?.map((c) => ({ ...c, name: categoryName(c, lang) })), [rawCategories, lang]);
  const value = useMemo<BillContextValue | undefined>(() => {
    if (!accounts || !categories || !members || !timezone) return undefined;
    const currency = accounts[0]?.currency ?? "VND";
    return {
      workspace,
      api,
      userId: user?.sub ?? "",
      currency,
      currencies: [...new Set([currency, ...accounts.map((a) => a.currency)])].sort(),
      accounts,
      categories,
      members,
      timezone,
      reload,
      tick,
      month,
      setMonth,
      lang,
      money: (minor, cur) => formatMoney(minor, cur ?? currency, lang),
      moneyCompact: (minor, cur) => formatCompactMoneyWithCurrency(minor, cur ?? currency, lang),
      memberName: (id) => {
        const m = members.find((x) => x.userId === id);
        return m ? m.displayName || m.email : id === user?.sub ? t("common.you") : t("common.someone");
      },
      categoryName: (id) => (id ? (categories.find((c) => c.id === id)?.name ?? t("common.noCategory")) : t("common.noCategory")),
      categoryOf: (id) => categories.find((c) => c.id === id),
      accountName: (id) => accounts.find((a) => a.id === id)?.name ?? t("common.privateAccount"),
      canWrite: can(ROUTES.write),
      canTemplate: can(ROUTES.templates),
      manager: workspace.role === "owner" || workspace.role === "admin",
      family,
      today: () => todayIn(timezone),
    };
  }, [accounts, categories, members, timezone, workspace, api, user?.sub, reload, tick, month, lang, t, can, family]);
  if (!value) return data.error ? <ErrorAlert error={data.error} /> : <Loading />;
  return (
    <Context.Provider value={value}>
      <MoneyFormatProvider locale={lang} currency={value.currency}>
        {children}
      </MoneyFormatProvider>
    </Context.Provider>
  );
}

export function useBill(): BillContextValue {
  const v = useContext(Context);
  if (!v) throw new Error("useBill needs a BillProvider");
  return v;
}
