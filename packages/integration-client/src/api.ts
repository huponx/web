import type { AuthClient } from "@huponx/auth-client";

// The calls of the integration service through the gateway (protojson: camelCase, int64 as a string, map as an object).

export type ConnectionStatus = "active" | "paused" | "error" | "action_required";

export interface ProviderField {
  key: string;
  label: string;
  /** A secret field is sealed by the service and never comes back. */
  secret: boolean;
  optional: boolean;
}

export interface Provider {
  id: string;
  name: string;
  enabled: boolean;
  specVersion: number;
  fields: ProviderField[];
  /** invoice | usage */
  kinds: string[];
  tested: boolean;
  /** What the provider is about (electricity, water, internet...); empty when its spec says nothing. */
  category: string;
  updatedAt?: string;
}

export interface Connection {
  id: string;
  workspaceId: string;
  ownerId: string;
  providerId: string;
  providerName: string;
  label: string;
  /** Non-secret parameters only. */
  params: Record<string, string>;
  hasCredentials: boolean;
  consumers: string[];
  /** A JSON object keyed by consumer. */
  consumerSettingsJson: string;
  status: ConnectionStatus;
  lastErrorReason: string;
  lastOkAt?: string;
  lastSyncAt?: string;
  createdAt?: string;
  /** When the status is action_required and the provider takes an answer: what to type, and until when. */
  challengeInputs: ProviderField[];
  challengeExpiresAt?: string;
}

export interface ResumeResult {
  ok: boolean;
  /** challenge_failed when the code was refused; the reason of any other failure of the provider. */
  errorReason: string;
  errorMessage: string;
  connection: Connection;
}

export interface IntegrationRecord {
  id: string;
  connectionId: string;
  dataset: string;
  kind: string;
  externalKey: string;
  payloadJson: string;
  occurredAt?: string;
  updatedAt?: string;
}

export interface ProviderVersion {
  specVersion: number;
  specJson: string;
  changedBy: string;
  changedAt?: string;
}

export interface AdminProvider {
  provider: Provider;
  specJson: string;
  history: ProviderVersion[];
}

export interface TraceStep {
  step: string;
  host: string;
  method: string;
  status: number;
  note: string;
  durationMs: number;
}

export interface TestResult {
  ok: boolean;
  errorReason: string;
  errorMessage: string;
  trace: TraceStep[];
  samples: IntegrationRecord[];
  recordCount: number;
}

export interface SpecCheck {
  ok: boolean;
  /** What is wrong and where (English); empty when ok. */
  error: string;
  fields: { key: string; label: string; secret: boolean }[];
  datasets: string[];
  kinds: string[];
}

export interface NewConnection {
  providerId: string;
  label: string;
  /** Every field of the provider; the secret ones are sealed by the service. */
  values: Record<string, string>;
  consumers: string[];
  /** "" when no consumer has settings. */
  consumerSettingsJson: string;
}

export interface ConnectionChange {
  label?: string;
  /** Overwrites the credentials and parameters when not empty. */
  values?: Record<string, string>;
  consumers?: string[];
  consumerSettingsJson?: string;
  action?: "pause" | "resume";
}

export interface RecordsQuery {
  kind?: string;
  /** YYYY-MM-DD */
  from?: string;
  to?: string;
  /** usage only: hour | day | month */
  granularity?: string;
  /** Records per page (the service allows up to 500, 100 when absent). */
  pageSize?: number;
  /** The `next` of the previous page. */
  pageToken?: string;
}

interface RawField {
  key?: string;
  label?: string;
  secret?: boolean;
  optional?: boolean;
}
interface RawProvider {
  id?: string;
  name?: string;
  enabled?: boolean;
  specVersion?: number;
  fields?: RawField[];
  kinds?: string[];
  tested?: boolean;
  category?: string;
  updatedAt?: string;
}
interface RawConnection {
  id?: string;
  workspaceId?: string;
  ownerId?: string;
  providerId?: string;
  providerName?: string;
  label?: string;
  params?: Record<string, string>;
  hasCredentials?: boolean;
  consumers?: string[];
  consumerSettingsJson?: string;
  status?: string;
  lastErrorReason?: string;
  lastOkAt?: string;
  lastSyncAt?: string;
  createdAt?: string;
  challengeInputs?: { key?: string; label?: string; secret?: boolean; optional?: boolean }[];
  challengeExpiresAt?: string;
}
interface RawRecord {
  id?: string;
  connectionId?: string;
  dataset?: string;
  kind?: string;
  externalKey?: string;
  payloadJson?: string;
  occurredAt?: string;
  updatedAt?: string;
}

const STATUSES: ConnectionStatus[] = ["active", "paused", "error", "action_required"];
const statusOf = (v?: string): ConnectionStatus => (STATUSES.includes(v as ConnectionStatus) ? (v as ConnectionStatus) : "active");

const provider = (p: RawProvider = {}): Provider => ({
  id: p.id ?? "",
  name: p.name ?? "",
  enabled: p.enabled ?? false,
  specVersion: p.specVersion ?? 0,
  fields: (p.fields ?? []).map((f) => ({ key: f.key ?? "", label: f.label ?? "", secret: f.secret ?? false, optional: f.optional ?? false })),
  kinds: p.kinds ?? [],
  tested: p.tested ?? false,
  category: p.category ?? "",
  updatedAt: p.updatedAt,
});

const connection = (c: RawConnection = {}): Connection => ({
  id: c.id ?? "",
  workspaceId: c.workspaceId ?? "",
  ownerId: c.ownerId ?? "",
  providerId: c.providerId ?? "",
  providerName: c.providerName ?? "",
  label: c.label ?? "",
  params: c.params ?? {},
  hasCredentials: c.hasCredentials ?? false,
  consumers: c.consumers ?? [],
  consumerSettingsJson: c.consumerSettingsJson ?? "",
  status: statusOf(c.status),
  lastErrorReason: c.lastErrorReason ?? "",
  lastOkAt: c.lastOkAt,
  lastSyncAt: c.lastSyncAt,
  createdAt: c.createdAt,
  challengeInputs: (c.challengeInputs ?? []).map((f) => ({ key: f.key ?? "", label: f.label || f.key || "", secret: f.secret ?? false, optional: f.optional ?? false })),
  challengeExpiresAt: c.challengeExpiresAt,
});

const record = (r: RawRecord = {}): IntegrationRecord => ({
  id: r.id ?? "",
  connectionId: r.connectionId ?? "",
  dataset: r.dataset ?? "",
  kind: r.kind ?? "",
  externalKey: r.externalKey ?? "",
  payloadJson: r.payloadJson ?? "",
  occurredAt: r.occurredAt,
  updatedAt: r.updatedAt,
});

const enc = encodeURIComponent;
const conn = (workspaceId: string, connectionId?: string) => `/api/integration/workspaces/${enc(workspaceId)}/connections${connectionId === undefined ? "" : `/${enc(connectionId)}`}`;

/** The calls of the integration service through the gateway. Credentials go out in the request that carries them and nowhere else. */
export function integrationApi(c: AuthClient) {
  return {
    providers: () => c.api<{ providers?: RawProvider[] }>("GET", "/api/integration/providers").then((r) => (r.providers ?? []).map(provider)),
    connections: (workspaceId: string) => c.api<{ connections?: RawConnection[] }>("GET", conn(workspaceId)).then((r) => (r.connections ?? []).map(connection)),
    createConnection: (workspaceId: string, n: NewConnection) => c.api<{ connection?: RawConnection }>("POST", conn(workspaceId), n).then((r) => connection(r.connection)),
    updateConnection: (workspaceId: string, connectionId: string, change: ConnectionChange) =>
      c
        .api<{ connection?: RawConnection }>("PUT", conn(workspaceId, connectionId), {
          ...(change.label !== undefined ? { setLabel: true, label: change.label } : {}),
          ...(change.values ? { values: change.values } : {}),
          ...(change.consumers !== undefined ? { setConsumers: true, consumers: change.consumers } : {}),
          ...(change.consumerSettingsJson !== undefined ? { setConsumerSettings: true, consumerSettingsJson: change.consumerSettingsJson } : {}),
          ...(change.action ? { action: change.action } : {}),
        })
        .then((r) => connection(r.connection)),
    /** Answers the code a login asked for. The code goes to the provider and is stored nowhere. */
    resumeConnection: (workspaceId: string, connectionId: string, values: Record<string, string>) =>
      c
        .api<{ connection?: RawConnection; ok?: boolean; errorReason?: string; errorMessage?: string }>("POST", `${conn(workspaceId, connectionId)}/resume`, { values })
        .then((r): ResumeResult => ({ ok: r.ok ?? false, errorReason: r.errorReason ?? "", errorMessage: r.errorMessage ?? "", connection: connection(r.connection) })),
    deleteConnection: (workspaceId: string, connectionId: string) => c.api("DELETE", conn(workspaceId, connectionId)),
    syncConnection: (workspaceId: string, connectionId: string) => c.api<{ connection?: RawConnection }>("POST", `${conn(workspaceId, connectionId)}/sync`, {}).then((r) => connection(r.connection)),
    records: (workspaceId: string, connectionId: string, q: RecordsQuery = {}) => {
      const query = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v) query.set(k, String(v));
      const qs = query.toString();
      return c.api<{ records?: RawRecord[]; nextPageToken?: string }>("GET", `${conn(workspaceId, connectionId)}/records${qs ? `?${qs}` : ""}`).then((r) => ({ records: (r.records ?? []).map(record), next: r.nextPageToken ?? "" }));
    },

    adminProviders: () => c.api<{ providers?: RawProvider[] }>("GET", "/api/integration/admin/providers").then((r) => (r.providers ?? []).map(provider)),
    adminProvider: (providerId: string) =>
      c.api<{ provider?: RawProvider; specJson?: string; history?: { specVersion?: number; specJson?: string; changedBy?: string; changedAt?: string }[] }>("GET", `/api/integration/admin/providers/${enc(providerId)}`).then((r): AdminProvider => ({
        provider: provider(r.provider),
        specJson: r.specJson ?? "",
        history: (r.history ?? []).map((h) => ({ specVersion: h.specVersion ?? 0, specJson: h.specJson ?? "", changedBy: h.changedBy ?? "", changedAt: h.changedAt })),
      })),
    adminPutProvider: (providerId: string, p: { name: string; enabled: boolean; specJson: string }) => c.api<{ provider?: RawProvider }>("PUT", `/api/integration/admin/providers/${enc(providerId)}`, p).then((r) => provider(r.provider)),
    /** Checks a spec without saving it or calling the provider: what is wrong and where, or what it defines. */
    adminValidateSpec: (specJson: string) =>
      c
        .api<{ ok?: boolean; error?: string; fields?: { key?: string; label?: string; secret?: boolean }[]; datasets?: string[]; kinds?: string[] }>("POST", "/api/integration/admin/provider-spec/validate", { specJson })
        .then((r): SpecCheck => ({ ok: r.ok ?? false, error: r.error ?? "", fields: (r.fields ?? []).map((f) => ({ key: f.key ?? "", label: f.label || f.key || "", secret: !!f.secret })), datasets: r.datasets ?? [], kinds: r.kinds ?? [] })),
    /** Runs the spec with credentials that exist only in this request. */
    adminTestProvider: (providerId: string, t: { specJson: string; values: Record<string, string>; dataset: string }) =>
      c
        .api<{
          ok?: boolean;
          errorReason?: string;
          errorMessage?: string;
          trace?: { step?: string; host?: string; method?: string; status?: number; note?: string; durationMs?: string | number }[];
          samples?: RawRecord[];
          recordCount?: number;
        }>("POST", `/api/integration/admin/providers/${enc(providerId)}/test`, t)
        .then((r): TestResult => ({
          ok: r.ok ?? false,
          errorReason: r.errorReason ?? "",
          errorMessage: r.errorMessage ?? "",
          trace: (r.trace ?? []).map((s) => ({ step: s.step ?? "", host: s.host ?? "", method: s.method ?? "", status: s.status ?? 0, note: s.note ?? "", durationMs: Number(s.durationMs ?? 0) })),
          samples: (r.samples ?? []).map(record),
          recordCount: r.recordCount ?? 0,
        })),
  };
}

/** The stream of the gateway that tells a device when one of its connections changes (see `useRealtime` of auth-client). */
export const eventsPath = (workspaceId: string): string => `/api/integration/workspaces/${enc(workspaceId)}/events`;

export type IntegrationApi = ReturnType<typeof integrationApi>;
