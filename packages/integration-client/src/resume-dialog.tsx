import { Actions, Button, ErrorAlert, ResponsiveDialog, useAction } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Connection, IntegrationApi } from "./api";
import { CredentialFields } from "./fields";
import type { IntegrationLabels } from "./labels";

export interface ResumeDialogProps {
  api: IntegrationApi;
  workspaceId: string;
  connection: Connection;
  labels: IntegrationLabels;
  locale?: string;
  open: boolean;
  onClose: () => void;
  onResumed: (c: Connection) => void;
}

/** The code (OTP, captcha) a provider asked for at login. It goes to the provider and is dropped from the form at once. */
export function ResumeDialog({ open, onClose, ...rest }: ResumeDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()} title={rest.labels.resumeDialog.title(rest.connection.label || rest.connection.providerName)} description={rest.labels.resumeDialog.hint}>
      <ResumeForm {...rest} onClose={onClose} />
    </ResponsiveDialog>
  );
}

function ResumeForm({ api, workspaceId, connection, labels, locale, onClose, onResumed }: Omit<ResumeDialogProps, "open">) {
  const act = useAction();
  const [values, setValues] = useState<Record<string, string>>({});
  const [refused, setRefused] = useState<string>();
  const until = connection.challengeExpiresAt ? new Date(connection.challengeExpiresAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sent = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
    setValues({}); // the code leaves the state at once, whatever the answer
    setRefused(undefined);
    const r = await act.run(() => api.resumeConnection(workspaceId, connection.id, sent), labels.resumeDialog.done);
    if (!r) return;
    if (r.ok) {
      onResumed(r.connection);
      onClose();
      return;
    }
    setRefused(labels.errorReason(r.errorReason));
    onResumed(r.connection); // the number of tries left, or a challenge that is over, shows on the card
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" autoComplete="off">
      <ErrorAlert error={act.error} />
      {refused ? (
        <p role="alert" className="text-sm text-destructive" data-testid="resume-refused">
          {refused}
        </p>
      ) : null}
      <CredentialFields fields={connection.challengeInputs} values={values} onChange={(k, v) => setValues((cur) => ({ ...cur, [k]: v }))} />
      {until ? <p className="text-xs text-muted-foreground">{labels.resumeDialog.until(until)}</p> : null}
      <Actions>
        <Button type="submit" busy={act.busy} disabled={connection.challengeInputs.some((f) => !f.optional && !(values[f.key] ?? "").trim())}>
          {labels.resumeDialog.submit}
        </Button>
      </Actions>
    </form>
  );
}
