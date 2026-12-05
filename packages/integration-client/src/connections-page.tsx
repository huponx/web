import { useRealtime } from "@huponx/auth-client";
import { Badge, Button, Card, CardContent, DoneAlert, ErrorAlert, Loading, PageTitle, tone, useAction, useConfirm, useLoad } from "@huponx/ui-kit";
import { KeyRound, MessageSquareCode, Pause, Play, Plug, RefreshCw, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { eventsPath } from "./api";
import type { Connection, ConnectionStatus, IntegrationApi } from "./api";
import { ConnectDialog } from "./connect-dialog";
import type { Consumer, ConsumerSettingsSlot } from "./connect-dialog";
import { CredentialsDialog } from "./credentials-dialog";
import { ResumeDialog } from "./resume-dialog";
import { SettingsDialog } from "./settings-dialog";
import type { IntegrationLabels } from "./labels";

const VARIANT: Record<ConnectionStatus, "success" | "secondary" | "destructive" | "warning"> = { active: "success", paused: "secondary", error: "destructive", action_required: "warning" };

export interface ConnectionsPageProps {
  api: IntegrationApi;
  workspaceId: string;
  labels: IntegrationLabels;
  consumers: Consumer[];
  consumerDefaults?: Record<string, Record<string, unknown>>;
  consumerSettings?: ConsumerSettingsSlot;
  /** Language of the dates. */
  locale?: string;
  /** Follow the realtime stream: the list reads again when a sync ends or another device changes a connection. Needs the AuthProvider of auth-client. */
  live?: boolean;
  /** Only the providers of this category (`electricity`...) and the accounts linked at them: an app about one thing does not list the accounts of another. */
  category?: string;
}

/** Its own component so that the hook (and the AuthProvider it needs) is there only when the page is live. */
function Live({ workspaceId, onChange }: { workspaceId: string; onChange: () => void }) {
  useRealtime(eventsPath(workspaceId), onChange);
  return null;
}

/** The accounts a workspace has linked at providers: status, last sync, and the actions (sync, pause, new password, delete). */
export function ConnectionsPage({ api, workspaceId, labels, consumers, consumerDefaults, consumerSettings, locale, live, category }: ConnectionsPageProps) {
  const list = useLoad(() => Promise.all([api.connections(workspaceId), api.providers()]), [api, workspaceId]);
  const act = useAction();
  const { confirm, dialog } = useConfirm(labels.confirm);
  const [connecting, setConnecting] = useState(false);
  const [password, setPassword] = useState<Connection>();
  const [editing, setEditing] = useState<Connection>();
  const [coding, setCoding] = useState<string>(); // the id of the connection whose code is being typed
  const [allConnections, allProviders] = list.data ?? [undefined, undefined];
  const providers = category ? allProviders?.filter((p) => p.category === category) : allProviders;
  const connections = category && providers ? allConnections?.filter((c) => providers.some((p) => p.id === c.providerId)) : allConnections;
  const name = (c: Connection) => c.label || c.providerName;
  const when = (v?: string) => (v ? new Date(v).toLocaleString(locale) : labels.never);

  const run = async (fn: () => Promise<unknown>, message: string) => {
    if ((await act.run(fn, message)) !== undefined) list.reload();
  };
  async function remove(c: Connection) {
    if (!(await confirm({ message: labels.removeConfirm(name(c)), confirmLabel: labels.remove }))) return;
    await run(() => api.deleteConnection(workspaceId, c.id), labels.removed);
  }

  const passwordProvider = password ? providers?.find((p) => p.id === password.providerId) : undefined;
  return (
    <>
      {dialog}
      {live ? <Live workspaceId={workspaceId} onChange={list.reload} /> : null}
      <PageTitle
        description={labels.hint}
        actions={
          <Button onClick={() => setConnecting(true)} disabled={!providers}>
            <Plug aria-hidden="true" />
            {labels.connect}
          </Button>
        }
      >
        {labels.title}
      </PageTitle>
      <div className="flex flex-col gap-4">
        <ErrorAlert error={list.error ?? act.error} />
        <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
        {list.loading ? <Loading /> : null}
        {connections && connections.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{labels.empty}</p> : null}
        {/* one card per account: the name and the status on top, the dates, then the actions in a row that wraps (no table: it overflowed on a phone) */}
        {connections?.map((c) => (
          <Card key={c.id} data-testid="connection-card">
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{name(c)}</span>
                  {c.label && c.label !== c.providerName ? <span className="truncate text-xs text-muted-foreground">{c.providerName}</span> : null}
                </div>
                <Badge variant={VARIANT[c.status]} data-testid="status-chip" data-status={c.status}>
                  {labels.status[c.status]}
                </Badge>
              </div>
              {c.lastErrorReason ? <p className="text-sm text-muted-foreground">{labels.lastError(labels.errorReason(c.lastErrorReason))}</p> : null}
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div className="flex flex-col">
                  <dt className="text-xs text-muted-foreground">{labels.columns.lastSync}</dt>
                  <dd>{when(c.lastSyncAt)}</dd>
                </div>
                <div className="flex flex-col">
                  <dt className="text-xs text-muted-foreground">{labels.columns.lastOk}</dt>
                  <dd>{when(c.lastOkAt)}</dd>
                </div>
              </dl>
              <div className="grid grid-cols-2 gap-2 border-t pt-4 sm:flex sm:flex-wrap sm:justify-end" data-testid="connection-actions">
                {c.status === "action_required" && c.challengeInputs.length > 0 ? (
                  <Button size="sm" aria-label={`${labels.enterCode}: ${name(c)}`} onClick={() => setCoding(c.id)} data-testid="enter-code">
                    <MessageSquareCode aria-hidden="true" />
                    {labels.enterCode}
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" className={tone.edit} aria-label={`${labels.sync}: ${name(c)}`} onClick={() => void run(() => api.syncConnection(workspaceId, c.id), labels.synced)}>
                  <RefreshCw aria-hidden="true" />
                  {labels.sync}
                </Button>
                {c.status === "paused" ? (
                  <Button variant="outline" size="sm" className={tone.ok} aria-label={`${labels.resume}: ${name(c)}`} onClick={() => void run(() => api.updateConnection(workspaceId, c.id, { action: "resume" }), labels.resumed)}>
                    <Play aria-hidden="true" />
                    {labels.resume}
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className={tone.revert} aria-label={`${labels.pause}: ${name(c)}`} onClick={() => void run(() => api.updateConnection(workspaceId, c.id, { action: "pause" }), labels.paused)}>
                    <Pause aria-hidden="true" />
                    {labels.pause}
                  </Button>
                )}
                {consumers.length > 0 ? (
                  <Button variant="outline" size="sm" className={tone.edit} aria-label={`${labels.settings}: ${name(c)}`} onClick={() => setEditing(c)}>
                    <SlidersHorizontal aria-hidden="true" />
                    {labels.settings}
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" className={tone.edit} aria-label={`${labels.updatePassword}: ${name(c)}`} disabled={!providers?.some((p) => p.id === c.providerId)} onClick={() => setPassword(c)}>
                  <KeyRound aria-hidden="true" />
                  {labels.updatePassword}
                </Button>
                <Button variant="outline" size="sm" className={tone.danger} aria-label={`${labels.remove}: ${name(c)}`} onClick={() => void remove(c)}>
                  <Trash2 aria-hidden="true" />
                  {labels.remove}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <ConnectDialog
        api={api}
        workspaceId={workspaceId}
        providers={providers ?? []}
        labels={labels}
        consumers={consumers}
        consumerDefaults={consumerDefaults}
        consumerSettings={consumerSettings}
        open={connecting}
        onClose={() => setConnecting(false)}
        onCreated={() => {
          list.reload();
        }}
      />
      {coding && connections?.find((c) => c.id === coding)?.challengeInputs.length ? (
        <ResumeDialog api={api} workspaceId={workspaceId} connection={connections.find((c) => c.id === coding)!} labels={labels} locale={locale} open onClose={() => setCoding(undefined)} onResumed={() => list.reload()} />
      ) : null}
      {editing ? (
        <SettingsDialog
          api={api}
          workspaceId={workspaceId}
          connection={editing}
          labels={labels}
          consumers={consumers}
          consumerDefaults={consumerDefaults}
          consumerSettings={consumerSettings}
          open
          onClose={() => setEditing(undefined)}
          onUpdated={list.reload}
        />
      ) : null}
      {password && passwordProvider ? <CredentialsDialog api={api} workspaceId={workspaceId} connection={password} provider={passwordProvider} labels={labels} open onClose={() => setPassword(undefined)} onUpdated={list.reload} /> : null}
    </>
  );
}
