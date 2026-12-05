import { Can, useAuth } from "@huponx/auth-client";
import { Download } from "lucide-react";
import { Badge, Button, Card, CardContent, DateTimePicker, Label, SplitButton, Tabs, TabsContent, TabsList, TabsTrigger, useAction, useLoad, usePaged } from "@huponx/ui-kit";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, DataTable, DoneAlert, ErrorAlert, Loading, LoadMore, Modal, PageTitle, SelectField, TextField } from "../components/common";
import { useConfirm } from "../components/ConfirmDialog";
import { ROUTES } from "../authz";
import { useActionName, useAudit, whenIso } from "../audit";
import type { AlertRule, AuditEvent, AuditFilter, ExportFormat } from "../audit";

const ANY = "any";
const SEVERITIES = ["SEVERITY_INFO", "SEVERITY_WARN", "SEVERITY_CRITICAL"] as const;
const RESULTS = ["RESULT_SUCCESS", "RESULT_FAILURE", "RESULT_DENIED"] as const;
const FORMATS: ExportFormat[] = ["EXPORT_FORMAT_PDF", "EXPORT_FORMAT_CSV", "EXPORT_FORMAT_JSONL"];

const tone: Record<string, "default" | "secondary" | "destructive"> = {
  SEVERITY_INFO: "secondary",
  SEVERITY_WARN: "default",
  SEVERITY_CRITICAL: "destructive",
};

/** The `datetime-local` value of a filter field as an RFC 3339 instant; empty stays empty. */
function instant(local: string): string {
  const d = local ? new Date(local) : undefined;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : "";
}

/** A picker with a label above it, laid out like the text fields of the filter. */
function PickerField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  if (children === undefined || children === null || children === "") return null;
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  );
}

/** One event in full: the fields of the table, the request it came from and its metadata. */
function EventDetails({ event: e, language, onClose }: { event: AuditEvent; language: string; onClose: () => void }) {
  const { t } = useTranslation();
  const name = useActionName();
  return (
    <Modal title={t("audit.detail.title")} onClose={onClose}>
      <dl className="flex flex-col gap-3">
        <Row name={t("audit.col.when")}>{whenIso(e.occurredAt, language)}</Row>
        <Row name={t("audit.col.action")}>
          <span>{name(e.action)}</span> <code className="text-xs text-muted-foreground">{e.action}</code>
        </Row>
        <Row name={t("audit.detail.service")}>{e.service}</Row>
        <Row name={t("audit.col.severity")}>{t(`audit.severity.${e.severity}`, { defaultValue: e.severity ?? "" })}</Row>
        <Row name={t("audit.col.result")}>{t(`audit.result.${e.result}`, { defaultValue: e.result ?? "" })}</Row>
        <Row name={t("audit.detail.visibility")}>{t(`audit.visibility.${e.visibility}`, { defaultValue: e.visibility ?? "" })}</Row>
        <Row name={t("audit.col.actor")}>{[e.actor?.id, e.actor?.clientId].filter(Boolean).join(" · ") || e.actor?.type?.replace("ACTOR_TYPE_", "").toLowerCase()}</Row>
        <Row name={t("audit.col.target")}>{e.target?.type ? `${e.target.type}:${e.target.id ?? ""}` : ""}</Row>
        <Row name={t("audit.col.workspace")}>{e.workspaceId}</Row>
        <Row name={t("audit.detail.ip")}>{e.ip}</Row>
        <Row name={t("audit.detail.request")}>{e.requestId}</Row>
        <Row name={t("audit.detail.id")}>
          <code>{e.id}</code>
        </Row>
        <Row name={t("audit.detail.hash")}>
          <code className="break-all text-xs">{e.hash}</code>
        </Row>
      </dl>
      {e.metadata && Object.keys(e.metadata).length > 0 ? (
        <div className="mt-4 flex flex-col gap-2">
          <h3 className="text-sm font-medium">{t("audit.detail.metadata")}</h3>
          <pre className="max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(e.metadata, null, 2)}</pre>
        </div>
      ) : null}
    </Modal>
  );
}

function Events() {
  const { t, i18n } = useTranslation();
  const api = useAudit();
  const name = useActionName();
  const [draft, setDraft] = useState({ category: "", action: "", actorId: "", workspaceId: "", severity: ANY, result: ANY, from: "", to: "" });
  const [filter, setFilter] = useState<AuditFilter>({});
  const [open, setOpen] = useState<string>();
  const paged = usePaged((token) => api.events(filter, token), [api, JSON.stringify(filter)]);
  const exp = useAction();
  const shown = open ? paged.items?.find((e) => e.id === open) : undefined;

  function apply() {
    setFilter({
      category: draft.category.trim(),
      action: draft.action.trim(),
      actorId: draft.actorId.trim(),
      workspaceId: draft.workspaceId.trim(),
      minSeverity: draft.severity === ANY ? "" : draft.severity,
      result: draft.result === ANY ? "" : draft.result,
      from: instant(draft.from),
      to: instant(draft.to),
    });
  }
  const text = (k: keyof typeof draft) => ({
    value: draft[k],
    onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value })),
    onClear: () => setDraft((d) => ({ ...d, [k]: "" })),
  });

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <form
          role="search"
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            apply();
          }}
        >
          <div className="grid gap-4 md:grid-cols-3">
            <TextField label={t("audit.filter.category")} {...text("category")} />
            <TextField label={t("audit.filter.action")} {...text("action")} />
            <TextField label={t("audit.filter.actor")} {...text("actorId")} />
            <TextField label={t("audit.filter.workspace")} {...text("workspaceId")} />
            <SelectField
              label={t("audit.filter.severity")}
              value={draft.severity}
              onValueChange={(v) => setDraft((d) => ({ ...d, severity: v }))}
              options={[{ value: ANY, label: t("audit.filter.any") }, ...SEVERITIES.map((s) => ({ value: s, label: t(`audit.severity.${s}`) }))]}
            />
            <SelectField
              label={t("audit.filter.result")}
              value={draft.result}
              onValueChange={(v) => setDraft((d) => ({ ...d, result: v }))}
              options={[{ value: ANY, label: t("audit.filter.any") }, ...RESULTS.map((s) => ({ value: s, label: t(`audit.result.${s}`) }))]}
            />
            <PickerField label={t("audit.filter.from")}>
              {(id) => <DateTimePicker id={id} value={draft.from} onChange={(v) => setDraft((d) => ({ ...d, from: v }))} max={draft.to ? draft.to.slice(0, 10) : undefined} locale={i18n.language} />}
            </PickerField>
            <PickerField label={t("audit.filter.to")}>
              {(id) => <DateTimePicker id={id} value={draft.to} onChange={(v) => setDraft((d) => ({ ...d, to: v }))} min={draft.from ? draft.from.slice(0, 10) : undefined} locale={i18n.language} />}
            </PickerField>
          </div>
          {/* export (a choice of format) on the left, the search that applies the filter on the right */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div>
              <Can route={ROUTES.auditExport}>
                <SplitButton
                  size="default"
                  variant="outline"
                  busy={exp.busy}
                  menuLabel={t("audit.export.more")}
                  testId="audit-export"
                  actions={FORMATS.map((f) => ({
                    key: f,
                    label: t("audit.export.as", { format: t(`audit.export.formats.${f}`) }),
                    icon: Download,
                    onSelect: () => void exp.run(() => api.startExport(f, filter, i18n.language.startsWith("vi") ? "vi" : "en"), t("audit.export.started")),
                  }))}
                />
              </Can>
            </div>
            <Button type="submit">{t("common.search")}</Button>
          </div>
        </form>
        <ErrorAlert error={paged.error ?? exp.error} />
        <DoneAlert watch={exp.doneId}>{exp.done}</DoneAlert>
        {paged.loading ? <Loading /> : null}
        {paged.items ? (
          <DataTable<AuditEvent>
            rows={paged.items}
            rowKey={(r) => r.id}
            columns={[
              { header: t("audit.col.when"), cell: (r) => whenIso(r.occurredAt, i18n.language) },
              { header: t("audit.col.action"), cell: (r) => <span title={`${r.service} · ${r.action}`}>{name(r.action)}</span> },
              { header: t("audit.col.actor"), cell: (r) => r.actor?.id || r.actor?.clientId || r.actor?.type?.replace("ACTOR_TYPE_", "").toLowerCase() || "" },
              { header: t("audit.col.target"), cell: (r) => (r.target?.type ? `${r.target.type}:${r.target.id ?? ""}` : "") },
              { header: t("audit.col.workspace"), cell: (r) => r.workspaceId ?? "" },
              { header: t("audit.col.severity"), cell: (r) => <Badge variant={tone[r.severity ?? ""] ?? "secondary"}>{t(`audit.severity.${r.severity}`, { defaultValue: r.severity ?? "" })}</Badge> },
              { header: t("audit.col.result"), cell: (r) => t(`audit.result.${r.result}`, { defaultValue: r.result ?? "" }) },
              {
                header: <span className="sr-only">{t("common.actions")}</span>,
                className: "text-right",
                cell: (r) => (
                  <Button variant="outline" size="sm" onClick={() => setOpen(r.id)} aria-haspopup="dialog">
                    {t("audit.details")}
                  </Button>
                ),
              },
            ]}
          />
        ) : null}
        {shown ? <EventDetails event={shown} language={i18n.language} onClose={() => setOpen(undefined)} /> : null}
        <LoadMore paged={paged} />
      </CardContent>
    </Card>
  );
}

function RetentionDays({ label, value, min, max, forever, onSave, onRemove, busy }: { label: string; value: number; min: number; max: number; forever: boolean; onSave: (days: number) => void; onRemove?: () => void; busy: boolean }) {
  const { t } = useTranslation();
  const [days, setDays] = useState(String(value));
  const n = Number(days);
  const valid = Number.isInteger(n) && ((forever && n === 0) || (n >= min && n <= max));
  return (
    <div className="flex flex-wrap items-end gap-3">
      <TextField label={label} type="number" value={days} onChange={(e) => setDays(e.target.value)} hint={forever ? t("audit.retention.foreverHint") : undefined} error={valid ? undefined : t("audit.retention.range", { min, max })} />
      <Button type="button" disabled={!valid || busy} onClick={() => onSave(n)}>
        {t("common.save")}
      </Button>
      {onRemove ? (
        <Button type="button" variant="outline" disabled={busy} onClick={onRemove}>
          {t("audit.retention.remove")}
        </Button>
      ) : null}
    </div>
  );
}

function Retention() {
  const { t, i18n } = useTranslation();
  const api = useAudit();
  const { can } = useAuth();
  const { confirm, dialog } = useConfirm();
  const r = useLoad(() => api.retention(), [api]);
  const purge = useLoad(() => api.purgeStatus(), [api]);
  const a = useAction();
  const [cat, setCat] = useState("");
  const [ws, setWs] = useState("");
  const write = can(ROUTES.setAuditRetention);

  if (r.error) return <ErrorAlert error={r.error} />;
  if (!r.data) return <Loading />;
  const d = r.data;
  const common = { min: d.minDays, max: d.maxDays, forever: d.allowForever, busy: a.busy };
  const save = (fn: () => Promise<unknown>) => void a.run(() => fn().then(() => r.reload()), t("audit.retention.saved"));

  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <ErrorAlert error={a.error} />
        <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">{t("audit.retention.global")}</h3>
          <p className="text-sm text-muted-foreground">{t("audit.retention.globalIntro")}</p>
          {write ? <RetentionDays key={`g${d.retentionDays}`} label={t("audit.retention.days")} value={d.retentionDays} {...common} onSave={(n) => save(() => api.setRetention(n))} /> : <p>{d.retentionDays || t("audit.retention.forever")}</p>}
        </section>
        <section className="flex flex-col gap-3">
          <h3 className="text-base font-semibold">{t("audit.retention.categories")}</h3>
          {d.categories.map((c) => (
            <RetentionDays
              key={`${c.category}${c.retentionDays}`}
              label={c.category}
              value={c.retentionDays}
              {...common}
              onSave={(n) => save(() => api.setCategoryRetention(c.category, n))}
              onRemove={write ? () => save(() => api.deleteCategoryRetention(c.category)) : undefined}
            />
          ))}
          {write ? (
            <div className="flex items-end gap-3">
              <TextField label={t("audit.retention.newCategory")} value={cat} onChange={(e) => setCat(e.target.value)} onClear={() => setCat("")} />
              <Button type="button" variant="outline" disabled={!cat.trim() || a.busy} onClick={() => (save(() => api.setCategoryRetention(cat.trim(), d.retentionDays)), setCat(""))}>
                {t("audit.retention.add")}
              </Button>
            </div>
          ) : null}
        </section>
        <section className="flex flex-col gap-3">
          <h3 className="text-base font-semibold">{t("audit.retention.workspaces")}</h3>
          {d.workspaces.map((w) => (
            <RetentionDays
              key={`${w.workspaceId}${w.retentionDays}`}
              label={w.workspaceId}
              value={w.retentionDays}
              {...common}
              onSave={(n) => save(() => api.setWorkspaceRetention(w.workspaceId, n))}
              onRemove={write ? () => save(() => api.deleteWorkspaceRetention(w.workspaceId)) : undefined}
            />
          ))}
          {write ? (
            <div className="flex items-end gap-3">
              <TextField label={t("audit.retention.newWorkspace")} value={ws} onChange={(e) => setWs(e.target.value)} onClear={() => setWs("")} />
              <Button type="button" variant="outline" disabled={!ws.trim() || a.busy} onClick={() => (save(() => api.setWorkspaceRetention(ws.trim(), d.retentionDays)), setWs(""))}>
                {t("audit.retention.add")}
              </Button>
            </div>
          ) : null}
        </section>
        <Can route={ROUTES.purgeAudit}>
          <section className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">{t("audit.retention.purge")}</h3>
            <p className="text-sm text-muted-foreground">{t("audit.retention.purgeIntro")}</p>
            {purge.data?.state && purge.data.state !== "none" ? (
              <p className="text-sm">
                {t(`audit.retention.state.${purge.data.state}`, { defaultValue: purge.data.state })}
                {purge.data.finishedAt ? ` · ${whenIso(purge.data.finishedAt, i18n.language)}` : ""}
                {purge.data.deleted ? ` · ${t("audit.retention.deleted", { count: Number(purge.data.deleted) })}` : ""}
                {purge.data.error ? ` · ${purge.data.error}` : ""}
              </p>
            ) : null}
            <Actions>
              <Button
                type="button"
                variant="outline"
                disabled={a.busy}
                onClick={async () => {
                  if (!(await confirm({ title: t("audit.retention.purge"), message: t("audit.retention.confirmPurge"), confirmLabel: t("audit.retention.purge") }))) return;
                  await a.run(() => api.purgeNow().then(() => purge.reload()), t("audit.retention.purgeQueued"));
                }}
              >
                {t("audit.retention.purge")}
              </Button>
              <Button type="button" variant="outline" onClick={purge.reload}>
                {t("audit.refresh")}
              </Button>
            </Actions>
          </section>
        </Can>
        {dialog}
      </CardContent>
    </Card>
  );
}

function Exports() {
  const { t, i18n } = useTranslation();
  const api = useAudit();
  const list = useLoad(() => api.exports(), [api]);
  const a = useAction();
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <ErrorAlert error={list.error ?? a.error} />
        <Actions>
          <Button type="button" variant="outline" onClick={list.reload}>
            {t("audit.refresh")}
          </Button>
        </Actions>
        {list.loading ? <Loading /> : null}
        {list.data ? (
          <DataTable
            rows={list.data}
            rowKey={(r) => r.id}
            columns={[
              { header: t("audit.col.when"), cell: (r) => whenIso(r.createdAt, i18n.language) },
              { header: t("audit.export.format"), cell: (r) => t(`audit.export.formats.${r.format}`, { defaultValue: r.format }) },
              { header: t("audit.col.status"), cell: (r) => <Badge variant={r.state === "EXPORT_STATE_FAILED" ? "destructive" : "secondary"}>{t(`audit.export.state.${r.state}`, { defaultValue: r.state })}</Badge> },
              { header: t("audit.export.rows"), cell: (r) => (r.rowsTotal && r.rowsTotal !== "0" ? `${r.rowsDone ?? 0} / ${r.rowsTotal}` : (r.rowsDone ?? "0")) },
              { header: t("audit.export.expires"), cell: (r) => whenIso(r.expiresAt, i18n.language) },
              {
                header: <span className="sr-only">{t("common.actions")}</span>,
                className: "text-right",
                cell: (r) =>
                  r.state === "EXPORT_STATE_DONE" ? (
                    <Button asChild variant="outline" size="sm">
                      <a href={api.downloadUrl(r.id)}>{t("audit.export.download")}</a>
                    </Button>
                  ) : r.state === "EXPORT_STATE_QUEUED" || r.state === "EXPORT_STATE_RUNNING" ? (
                    <Button variant="outline" size="sm" onClick={() => void a.run(() => api.cancelExport(r.id).then(list.reload))}>
                      {t("common.cancel")}
                    </Button>
                  ) : null,
              },
            ]}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

const NEW_RULE: AlertRule = { name: "", enabled: true, category: "", actionPrefix: "", minSeverity: "SEVERITY_CRITICAL", threshold: 1, windowSeconds: 300, groupBy: "", cooldownSeconds: 900, recipientUserIds: [] };

function Alerts() {
  const { t } = useTranslation();
  const api = useAudit();
  const { can } = useAuth();
  const { confirm, dialog } = useConfirm();
  const list = useLoad(() => api.alertRules(), [api]);
  const a = useAction();
  const [draft, setDraft] = useState<AlertRule>(NEW_RULE);
  const [recipients, setRecipients] = useState("");
  const write = can(ROUTES.setAuditAlertRule);

  async function submit() {
    const ids = recipients.split(/[\s,]+/).filter(Boolean);
    const ok = await a.run(() => api.saveAlertRule({ ...draft, recipientUserIds: ids }).then(() => true), t("audit.alerts.saved"));
    if (ok) {
      setDraft(NEW_RULE);
      setRecipients("");
      list.reload();
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <ErrorAlert error={list.error ?? a.error} />
        <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
        {list.loading ? <Loading /> : null}
        {list.data ? (
          <DataTable<AlertRule>
            rows={list.data}
            rowKey={(r) => r.id ?? r.name}
            columns={[
              { header: t("audit.alerts.name"), cell: (r) => r.name },
              { header: t("audit.alerts.match"), cell: (r) => [r.category, r.actionPrefix, r.minSeverity && t(`audit.severity.${r.minSeverity}`, { defaultValue: r.minSeverity })].filter(Boolean).join(" · ") },
              { header: t("audit.alerts.when"), cell: (r) => t("audit.alerts.whenValue", { count: r.threshold, seconds: r.windowSeconds }) },
              { header: t("audit.alerts.enabled"), cell: (r) => (r.enabled ? t("audit.alerts.on") : t("audit.alerts.off")) },
              {
                header: <span className="sr-only">{t("common.actions")}</span>,
                className: "text-right",
                cell: (r) =>
                  write && r.id ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        if (!(await confirm({ title: t("common.delete"), message: t("audit.alerts.confirmDelete", { name: r.name }), confirmLabel: t("common.delete") }))) return;
                        if ((await a.run(() => api.deleteAlertRule(r.id as string).then(() => true))) !== undefined) list.reload();
                      }}
                    >
                      {t("common.delete")}
                    </Button>
                  ) : null,
              },
            ]}
          />
        ) : null}
        {write ? (
          <form
            className="flex flex-col gap-4 border-t pt-4"
            onSubmit={(ev) => {
              ev.preventDefault();
              void submit();
            }}
          >
            <h3 className="text-base font-semibold">{t("audit.alerts.add")}</h3>
            <div className="grid gap-4 md:grid-cols-3">
              <TextField label={t("audit.alerts.name")} value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
              <TextField label={t("audit.filter.category")} value={draft.category ?? ""} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} />
              <TextField label={t("audit.alerts.actionPrefix")} value={draft.actionPrefix ?? ""} onChange={(e) => setDraft((d) => ({ ...d, actionPrefix: e.target.value }))} />
              <SelectField
                label={t("audit.filter.severity")}
                value={draft.minSeverity || ANY}
                onValueChange={(v) => setDraft((d) => ({ ...d, minSeverity: v === ANY ? "" : v }))}
                options={[{ value: ANY, label: t("audit.filter.any") }, ...SEVERITIES.map((s) => ({ value: s, label: t(`audit.severity.${s}`) }))]}
              />
              <TextField label={t("audit.alerts.threshold")} type="number" value={String(draft.threshold)} onChange={(e) => setDraft((d) => ({ ...d, threshold: Number(e.target.value) }))} />
              <TextField label={t("audit.alerts.window")} type="number" value={String(draft.windowSeconds)} onChange={(e) => setDraft((d) => ({ ...d, windowSeconds: Number(e.target.value) }))} />
              <SelectField
                label={t("audit.alerts.groupBy")}
                value={draft.groupBy || ANY}
                onValueChange={(v) => setDraft((d) => ({ ...d, groupBy: v === ANY ? "" : v }))}
                options={[ANY, "actor", "ip", "workspace"].map((g) => ({ value: g, label: t(`audit.alerts.group.${g}`) }))}
              />
              <TextField label={t("audit.alerts.cooldown")} type="number" value={String(draft.cooldownSeconds ?? 0)} onChange={(e) => setDraft((d) => ({ ...d, cooldownSeconds: Number(e.target.value) }))} />
              <TextField label={t("audit.alerts.recipients")} value={recipients} onChange={(e) => setRecipients(e.target.value)} hint={t("audit.alerts.recipientsHint")} />
            </div>
            <Actions>
              <Button type="submit" disabled={a.busy || !draft.name.trim() || !recipients.trim() || draft.threshold < 1 || draft.windowSeconds < 1}>
                {t("common.save")}
              </Button>
            </Actions>
          </form>
        ) : null}
        {dialog}
      </CardContent>
    </Card>
  );
}

function Verify() {
  const { t } = useTranslation();
  const api = useAudit();
  const a = useAction();
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.verify>>>();
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("audit.verify.intro")}</p>
        <ErrorAlert error={a.error} />
        <Actions>
          <Button type="button" variant="outline" disabled={a.busy} onClick={async () => setRes(await a.run(() => api.verify()))}>
            {a.busy ? t("common.loading") : t("audit.verify.run")}
          </Button>
        </Actions>
        {res ? (
          <p role="status" className={res.ok ? "text-sm" : "text-sm text-destructive"}>
            {res.ok ? t("audit.verify.ok", { count: Number(res.checked ?? 0) }) : t("audit.verify.broken", { id: res.brokenEventId ?? "", reason: res.reason ?? "" })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The audit trail: every recorded event with its filters, the retention (how long events are kept), the exports, the alert rules and the integrity check. */
export function Audit() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const tabs = [
    { id: "events", show: can(ROUTES.searchAuditEvents), el: <Events /> },
    { id: "retention", show: can(ROUTES.getAuditRetention), el: <Retention /> },
    { id: "exports", show: can(ROUTES.auditExport), el: <Exports /> },
    { id: "alerts", show: can(ROUTES.listAuditAlertRules), el: <Alerts /> },
    { id: "verify", show: can(ROUTES.verifyAudit), el: <Verify /> },
  ].filter((x) => x.show);
  const [tab, setTab] = useState<string>();
  const current = tab && tabs.some((x) => x.id === tab) ? tab : tabs[0]?.id;
  return (
    <>
      <PageTitle description={t("audit.intro")}>{t("audit.title")}</PageTitle>
      {current ? (
        <Tabs value={current} onValueChange={setTab}>
          <TabsList>
            {tabs.map((x) => (
              <TabsTrigger key={x.id} value={x.id}>
                {t(`audit.tab.${x.id}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((x) => (
            <TabsContent key={x.id} value={x.id}>
              {x.el}
            </TabsContent>
          ))}
        </Tabs>
      ) : null}
    </>
  );
}
