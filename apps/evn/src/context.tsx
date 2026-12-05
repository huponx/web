import { useAuth, useRealtime } from "@huponx/auth-client";
import { eventsPath, integrationApi } from "@huponx/integration-client";
import type { Connection, IntegrationApi, Provider } from "@huponx/integration-client";
import { ErrorAlert, Loading, todayIn, useLoad } from "@huponx/ui-kit";
import type { Workspace } from "@huponx/workspace-client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { allRecords } from "./evnData";
import { monthStart, shiftMonth } from "./lib/dates";
import { parseEvnSettings } from "./lib/settings";
import type { EvnSettings } from "./lib/settings";
import { ALL_METERS, daily, metersOf, monthly, monthUsageOf, parseInvoice, usageOf } from "./lib/usage";
import type { Day, DayUsage, Invoice, MonthKwh, MonthUsage } from "./lib/usage";

/** The days of Vietnam: EVN reads meters there. */
export const TIME_ZONE = "Asia/Ho_Chi_Minh";

/** How many months back the usage is read: the last 12, the current one included. */
export const MONTHS_BACK = 11;

export interface EvnContextValue {
  workspace: Workspace;
  api: IntegrationApi;
  lang: string;
  /** Today as YYYY-MM-DD in Vietnam. */
  today: () => string;
  /** The accounts of the workspace whose provider brings `usage` records. */
  connections: Connection[];
  connection?: Connection;
  chooseConnection: (id: string) => void;
  /** The settings of the evn consumer of the chosen connection (the defaults when none are stored). */
  settings: EvnSettings;
  meters: string[];
  /** A meter id or `all`. */
  meter: string;
  chooseMeter: (id: string) => void;
  /** The days of the chosen meter (or of all of them added), oldest first; undefined while loading. */
  days?: Day[];
  /** The history of the consumption by month (the last two years EVN keeps) of the chosen meter, oldest first; empty when the provider gives none. */
  months: MonthKwh[];
  invoices: Invoice[];
  /** Reading the usage of the chosen account. */
  loading: boolean;
  error: unknown;
  /** Reads the accounts and the records again. */
  reload: () => void;
  /** Reads the accounts again (after a change of their settings). */
  reloadConnections: () => void;
}

const Context = createContext<EvnContextValue | undefined>(undefined);

export interface EvnProviderProps {
  workspace: Workspace;
  children: ReactNode;
  /** Tests give a fake API and a fixed day; the app builds them from the session. */
  api?: IntegrationApi;
  today?: string;
}

/** The provider of an account that reports electricity usage: its category says electricity (a water provider may report usage too) and it brings usage. */
const usageProvider = (providers: Provider[], c: Connection) => providers.find((p) => p.id === c.providerId && p.category === "electricity" && p.kinds.includes("usage"));

/** Reads the accounts of one workspace, then the usage (and the invoices) of the chosen one. It is keyed by the workspace, so nothing of another one stays on screen. */
export function EvnProvider({ workspace, children, api: given, today: fixedToday }: EvnProviderProps) {
  const { client } = useAuth();
  const { i18n } = useTranslation();
  const own = useMemo(() => integrationApi(client), [client]);
  const api = given ?? own;
  const lang = i18n.resolvedLanguage ?? "en";
  const today = useCallback(() => fixedToday ?? todayIn(TIME_ZONE), [fixedToday]);
  const list = useLoad(() => Promise.all([api.connections(workspace.id), api.providers()]), [api, workspace.id]);
  const [tick, setTick] = useState(0);
  const reloadList = list.reload;
  const reload = useCallback(() => {
    reloadList();
    setTick((n) => n + 1);
  }, [reloadList]);
  // a sync ended or another device changed an account: the stream says so
  useRealtime(eventsPath(workspace.id), reload);

  const connections = useMemo(() => {
    const [all, providers] = list.data ?? [[], []];
    return all.filter((c) => usageProvider(providers, c));
  }, [list.data]);
  const [chosen, setChosen] = useState<string>();
  const connection = connections.find((c) => c.id === chosen) ?? connections[0];
  const hasInvoices = useMemo(() => !!connection && !!list.data?.[1].find((p) => p.id === connection.providerId)?.kinds.includes("invoice"), [connection, list.data]);
  const connectionId = connection?.id;

  const month = today().slice(0, 7);
  const data = useLoad(async () => {
    if (!connectionId) return { id: "", usage: [] as DayUsage[], monthUsage: [] as MonthUsage[], invoices: [] as Invoice[] };
    const [usage, monthUsage, invoices] = await Promise.all([
      allRecords(api, workspace.id, connectionId, { kind: "usage", granularity: "day", from: monthStart(shiftMonth(month, -MONTHS_BACK)), to: today() }),
      allRecords(api, workspace.id, connectionId, { kind: "usage", granularity: "month" }),
      hasInvoices ? allRecords(api, workspace.id, connectionId, { kind: "invoice" }) : Promise.resolve([]),
    ]);
    return { id: connectionId, usage: usageOf(usage), monthUsage: monthUsageOf(monthUsage), invoices: invoices.flatMap((r) => parseInvoice(r) ?? []) };
  }, [api, workspace.id, connectionId, hasInvoices, month, tick]);

  // what was read for another account (the one chosen before) is not shown for this one
  const ready = data.data && data.data.id === (connectionId ?? "") ? data.data : undefined;
  const [meterChoice, setMeterChoice] = useState(ALL_METERS);
  const meters = useMemo(() => metersOf(ready?.usage ?? []), [ready]);
  const meter = meters.includes(meterChoice) ? meterChoice : ALL_METERS;
  const days = useMemo(() => (ready ? daily(ready.usage, meter) : undefined), [ready, meter]);
  const months = useMemo(() => (ready ? monthly(ready.monthUsage, meter) : []), [ready, meter]);
  const settings = useMemo(() => parseEvnSettings(connection?.consumerSettingsJson ?? ""), [connection?.consumerSettingsJson]);

  const value = useMemo<EvnContextValue | undefined>(() => {
    if (!list.data) return undefined;
    return {
      workspace,
      api,
      lang,
      today,
      connections,
      connection,
      chooseConnection: setChosen,
      settings,
      meters,
      meter,
      chooseMeter: setMeterChoice,
      days,
      months,
      invoices: ready?.invoices ?? [],
      loading: !ready && data.error === undefined,
      error: data.error,
      reload,
      reloadConnections: reloadList,
    };
  }, [list.data, workspace, api, lang, today, connections, connection, settings, meters, meter, days, months, ready, data.error, reload, reloadList]);
  if (!value) return list.error ? <ErrorAlert error={list.error} /> : <Loading />;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useEvn(): EvnContextValue {
  const v = useContext(Context);
  if (!v) throw new Error("useEvn needs an EvnProvider");
  return v;
}
