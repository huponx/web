import type { AuthClient } from "@huponx/auth-client";
import { useAuth } from "@huponx/auth-client";
import type { Page } from "@huponx/ui-kit";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

// The audit calls of the gateway a signed-in user may make: the own security events, and the events of a workspace the
// user owns or administers. protojson: camelCase, enums by name, timestamps as RFC 3339.

export interface AuditEvent {
  id: string;
  occurredAt?: string;
  category: string;
  action: string;
  severity?: string;
  result?: string;
  actor?: { id?: string };
  target?: { type?: string; id?: string };
  ip?: string;
  userAgent?: string;
}

export type ExportFormat = "EXPORT_FORMAT_CSV" | "EXPORT_FORMAT_JSONL" | "EXPORT_FORMAT_PDF";

const PAGE = 50;

export function auditApi(c: AuthClient) {
  return {
    myEvents: (token = ""): Promise<Page<AuditEvent>> =>
      c
        .api<{ events?: AuditEvent[]; nextPageToken?: string }>("GET", `/api/audit/me/events?${new URLSearchParams({ pageSize: String(PAGE), ...(token ? { pageToken: token } : {}) })}`)
        .then((r) => ({ items: r.events ?? [], next: r.nextPageToken ?? "" })),
    workspaceEvents: (workspaceId: string, token = ""): Promise<Page<AuditEvent> & { retentionDays: number }> =>
      c
        .api<{ events?: AuditEvent[]; nextPageToken?: string; retentionDays?: number }>("POST", `/api/audit/workspaces/${encodeURIComponent(workspaceId)}/events/search`, { pageSize: PAGE, pageToken: token })
        .then((r) => ({ items: r.events ?? [], next: r.nextPageToken ?? "", retentionDays: r.retentionDays ?? 0 })),
    /** Queues an export of the own events (no workspace id) or of a workspace; the user is told when the file is ready. */
    startExport: (format: ExportFormat, locale: string, workspaceId?: string) => c.api<unknown>("POST", "/api/audit/exports", { scope: workspaceId ? "EXPORT_SCOPE_WORKSPACE" : "EXPORT_SCOPE_ME", format, workspaceId: workspaceId ?? "", locale }),
    /** The exports made here: the own events (no workspace id) or those of one workspace. The exports an administrator made in the admin app (any other scope) are not listed. */
    exports: (workspaceId?: string) =>
      c
        .api<{ exports?: { id: string; format: ExportFormat; state: string; createdAt?: string; scope?: string; workspaceId?: string }[] }>("GET", "/api/audit/me/exports?pageSize=50")
        .then((r) =>
          (r.exports ?? []).filter((x) => (workspaceId ? x.scope === "EXPORT_SCOPE_WORKSPACE" && x.workspaceId === workspaceId : x.scope === "EXPORT_SCOPE_ME")),
        ),
    downloadUrl: (id: string) => `${c.apiBase}/api/audit/exports/${encodeURIComponent(id)}/download`,
  };
}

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

export function useAudit() {
  const { client } = useAuth();
  return useMemo(() => auditApi(client), [client]);
}

export function whenIso(iso: string | undefined, language: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(language);
}
