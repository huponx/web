import type { AuthClient } from "@huponx/auth-client";
import { useAuth } from "@huponx/auth-client";
import type { Page } from "@huponx/ui-kit";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

// The audit calls of the gateway. protojson: camelCase, int64 as a string, enums by name, timestamps as RFC 3339.

export type Severity = "SEVERITY_INFO" | "SEVERITY_WARN" | "SEVERITY_CRITICAL";
export type AuditResult = "RESULT_SUCCESS" | "RESULT_FAILURE" | "RESULT_DENIED";
export type ExportFormat = "EXPORT_FORMAT_CSV" | "EXPORT_FORMAT_JSONL" | "EXPORT_FORMAT_PDF";
export type ExportState = "EXPORT_STATE_QUEUED" | "EXPORT_STATE_RUNNING" | "EXPORT_STATE_DONE" | "EXPORT_STATE_FAILED" | "EXPORT_STATE_CANCELLED" | "EXPORT_STATE_EXPIRED";

export interface AuditEvent {
  id: string;
  occurredAt?: string;
  service?: string;
  category: string;
  action: string;
  severity?: Severity;
  visibility?: string;
  result?: AuditResult;
  actor?: { type?: string; id?: string; clientId?: string };
  workspaceId?: string;
  target?: { type?: string; id?: string };
  ip?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
  hash?: string;
}

export interface AuditFilter {
  actorId?: string;
  workspaceId?: string;
  category?: string;
  action?: string;
  minSeverity?: string;
  result?: string;
  from?: string;
  to?: string;
}

export interface Retention {
  retentionDays: number;
  categories: { category: string; retentionDays: number }[];
  workspaces: { workspaceId: string; retentionDays: number }[];
  minDays: number;
  maxDays: number;
  allowForever: boolean;
}

export interface PurgeStatus {
  state?: string;
  requestedAt?: string;
  finishedAt?: string;
  deleted?: string;
  error?: string;
}

export interface AuditExport {
  id: string;
  scope?: string;
  format: ExportFormat;
  state: ExportState;
  rowsDone?: string;
  rowsTotal?: string;
  sizeBytes?: string;
  sha256?: string;
  error?: string;
  createdAt?: string;
  finishedAt?: string;
  expiresAt?: string;
}

export interface AlertRule {
  id?: string;
  name: string;
  enabled?: boolean;
  category?: string;
  actionPrefix?: string;
  minSeverity?: string;
  result?: string;
  threshold: number;
  windowSeconds: number;
  groupBy?: string;
  cooldownSeconds?: number;
  recipientUserIds?: string[];
}

export interface VerifyResult {
  ok?: boolean;
  checked?: string;
  brokenEventId?: string;
  reason?: string;
}

const PAGE = 50;

/** The filter as the body of a search: empty fields are left out. */
function clean(f: AuditFilter): AuditFilter {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as AuditFilter;
}

export function auditApi(c: AuthClient) {
  const e = encodeURIComponent;
  return {
    events: (filter: AuditFilter, token = ""): Promise<Page<AuditEvent>> =>
      c.api<{ events?: AuditEvent[]; nextPageToken?: string }>("POST", "/api/audit/events/search", { filter: clean(filter), pageSize: PAGE, pageToken: token }).then((r) => ({ items: r.events ?? [], next: r.nextPageToken ?? "" })),
    myEvents: (token = ""): Promise<Page<AuditEvent>> =>
      c
        .api<{ events?: AuditEvent[]; nextPageToken?: string }>("GET", `/api/audit/me/events?${new URLSearchParams({ pageSize: String(PAGE), ...(token ? { pageToken: token } : {}) })}`)
        .then((r) => ({ items: r.events ?? [], next: r.nextPageToken ?? "" })),
    retention: () => c.api<Partial<Retention>>("GET", "/api/audit/retention").then((r) => ({ retentionDays: 0, categories: [], workspaces: [], minDays: 0, maxDays: 0, allowForever: false, ...r }) as Retention),
    setRetention: (days: number) => c.api<unknown>("PUT", "/api/audit/retention", { retentionDays: days }),
    setCategoryRetention: (category: string, days: number) => c.api<unknown>("PUT", `/api/audit/retention/categories/${e(category)}`, { retentionDays: days }),
    deleteCategoryRetention: (category: string) => c.api<unknown>("DELETE", `/api/audit/retention/categories/${e(category)}`),
    setWorkspaceRetention: (workspaceId: string, days: number) => c.api<unknown>("PUT", `/api/audit/retention/workspaces/${e(workspaceId)}`, { retentionDays: days }),
    deleteWorkspaceRetention: (workspaceId: string) => c.api<unknown>("DELETE", `/api/audit/retention/workspaces/${e(workspaceId)}`),
    purgeNow: () => c.api<unknown>("POST", "/api/audit/retention/purge", {}),
    purgeStatus: () => c.api<PurgeStatus>("GET", "/api/audit/retention/purge"),

    startExport: (format: ExportFormat, filter: AuditFilter, locale: string) => c.api<{ export?: AuditExport }>("POST", "/api/audit/exports", { scope: "EXPORT_SCOPE_ADMIN", format, filter: clean(filter), locale }).then((r) => r.export),
    exports: () => c.api<{ exports?: AuditExport[] }>("GET", "/api/audit/me/exports?pageSize=20").then((r) => r.exports ?? []),
    cancelExport: (id: string) => c.api<unknown>("POST", `/api/audit/exports/${e(id)}/cancel`, {}),
    /** The URL the browser opens to download a finished export (the session cookie authorizes it). */
    downloadUrl: (id: string) => `${c.apiBase}/api/audit/exports/${e(id)}/download`,

    alertRules: () => c.api<{ rules?: AlertRule[] }>("GET", "/api/audit/alert-rules").then((r) => r.rules ?? []),
    saveAlertRule: (rule: AlertRule) => c.api<unknown>("POST", "/api/audit/alert-rules", { rule }),
    deleteAlertRule: (id: string) => c.api<unknown>("DELETE", `/api/audit/alert-rules/${e(id)}`),

    verify: () => c.api<VerifyResult>("POST", "/api/audit/verify", {}),
  };
}

export type AuditApi = ReturnType<typeof auditApi>;

type ActionNames = Record<string, Record<string, string>>;
const namesOf = new WeakMap<object, Promise<ActionNames>>();

/**
 * The name of an audit action in the language of the page. The names are defined once, in the audit service (the same
 * list names the actions of the PDF export), and fetched once per session. Until they arrive, and for an action
 * nobody named, the code is shown.
 */
export function useActionName(): (action: string) => string {
  const { client } = useAuth();
  const { i18n } = useTranslation();
  const [names, setNames] = useState<ActionNames>({});
  useEffect(() => {
    let live = true;
    let p = namesOf.get(client);
    if (!p) {
      p = client
        .api<{ actions?: { action: string; names?: Record<string, string> }[] }>("GET", "/api/audit/actions")
        .then((r) => Object.fromEntries((r.actions ?? []).map((a) => [a.action, a.names ?? {}])));
      namesOf.set(client, p);
      p.catch(() => namesOf.delete(client));
    }
    p.then((n) => live && setNames(n)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client]);
  const lang = i18n.language.split("-")[0] ?? "en";
  return useCallback((action: string) => names[action]?.[lang] || names[action]?.en || action, [names, lang]);
}

export function useAudit(): AuditApi {
  const { client } = useAuth();
  return useMemo(() => auditApi(client), [client]);
}

/** An RFC 3339 time of the API for a person; empty when unset. */
export function whenIso(iso: string | undefined, language: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(language);
}
