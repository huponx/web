import { Download } from "lucide-react";
import { Button, Card, CardContent, DoneAlert, ErrorAlert, LoadMore, Loading, PageTitle, SplitButton, useAction, useLoad, usePaged } from "@huponx/ui-kit";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useActionName, useAudit, whenIso } from "../audit";
import type { AuditEvent, ExportFormat } from "../audit";

const FORMATS: ExportFormat[] = ["EXPORT_FORMAT_PDF", "EXPORT_FORMAT_CSV", "EXPORT_FORMAT_JSONL"];

/** The export button with its format, and the exports already made with their download links. */
function ExportPanel({ workspaceId }: { workspaceId?: string }) {
  const { t, i18n } = useTranslation();
  const api = useAudit();
  const list = useLoad(() => api.exports(workspaceId), [api, workspaceId]);
  const a = useAction();
  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <div className="flex flex-wrap items-end justify-end gap-3">
        {/* The first format (PDF) is the button; the others are in its menu. */}
        <SplitButton
          size="default"
          variant="outline"
          busy={a.busy}
          menuLabel={t("activity.export.more")}
          testId="activity-export"
          actions={FORMATS.map((f) => ({
            key: f,
            label: t("activity.export.as", { format: t(`activity.export.formats.${f}`) }),
            icon: Download,
            onSelect: () => void a.run(() => api.startExport(f, i18n.language.startsWith("vi") ? "vi" : "en", workspaceId).then(list.reload), t("activity.export.started")),
          }))}
        />
        <Button type="button" variant="outline" onClick={list.reload}>
          {t("activity.refresh")}
        </Button>
      </div>
      <ErrorAlert error={a.error ?? list.error} />
      <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
      {list.data?.length ? (
        <ul className="flex flex-col gap-1 text-sm">
          {list.data.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3">
              <span>{whenIso(x.createdAt, i18n.language)}</span>
              <span>{t(`activity.export.formats.${x.format}`, { defaultValue: x.format })}</span>
              <span>{t(`activity.export.state.${x.state}`, { defaultValue: x.state })}</span>
              {x.state === "EXPORT_STATE_DONE" ? (
                <a className="underline" href={api.downloadUrl(x.id)}>
                  {t("activity.export.download")}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Events({ load, showDevice }: { load: (token: string) => Promise<{ items: AuditEvent[]; next: string }>; showDevice: boolean }) {
  const { t, i18n } = useTranslation();
  const paged = usePaged(load, [load]);
  const name = useActionName();
  return (
    <>
      <ErrorAlert error={paged.error} />
      {paged.loading ? <Loading /> : null}
      {paged.items ? (
        paged.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("activity.empty")}</p>
        ) : (
          // A list and not a table: on a phone each event is a block that wraps, so the page never scrolls sideways.
          <ul className="divide-y rounded-md border">
            {paged.items.map((r) => {
              const detail = showDevice ? [r.ip, r.userAgent].filter(Boolean).join(" · ") : r.target?.type ? `${r.target.type}:${r.target.id ?? ""}` : "";
              const result = t(`activity.result.${r.result}`, { defaultValue: "" });
              return (
                <li key={r.id} className="flex flex-col gap-1 p-3 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-4">
                  <time className="text-xs text-muted-foreground sm:text-sm" dateTime={r.occurredAt}>
                    {whenIso(r.occurredAt, i18n.language)}
                  </time>
                  <div className="min-w-0">
                    <div className="break-words text-sm font-medium">{name(r.action)}</div>
                    {detail ? <div className="break-all text-xs text-muted-foreground">{detail}</div> : null}
                  </div>
                  {result ? <span className="text-xs text-muted-foreground sm:text-sm">{result}</span> : null}
                </li>
              );
            })}
          </ul>
        )
      ) : null}
      <LoadMore paged={paged} />
    </>
  );
}

/** The page of the own activity: the sign-ins and the security changes of the account, with the address and device. */
export function MyActivityPage() {
  const { t } = useTranslation();
  const api = useAudit();
  const load = useCallback((token: string) => api.myEvents(token), [api]);
  return (
    <>
      <PageTitle>{t("nav.myActivity")}</PageTitle>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t("activity.description")}</p>
          <Events load={load} showDevice />
          <ExportPanel />
        </CardContent>
      </Card>
    </>
  );
}

/** The events of a workspace, for its owner and admins (without the address and device of the members). */
export function WorkspaceAudit({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation();
  const api = useAudit();
  const [retention, setRetention] = useState(0);
  // A stable function: a new one on every render would restart the load each time the retention is set.
  const load = useCallback(
    (token: string) =>
      api.workspaceEvents(workspaceId, token).then((r) => {
        setRetention(r.retentionDays);
        return r;
      }),
    [api, workspaceId],
  );
  return (
    <>
      <h2 className="text-lg font-semibold">{t("activity.workspaceTitle")}</h2>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{retention ? t("activity.retention", { days: retention }) : t("activity.workspaceDescription")}</p>
          <Events load={load} showDevice={false} />
          <ExportPanel workspaceId={workspaceId} />
        </CardContent>
      </Card>
    </>
  );
}
