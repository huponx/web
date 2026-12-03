import { Actions, Button, ErrorAlert, ResponsiveDialog, useAction } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Connection, IntegrationApi, Provider } from "./api";
import { complete, CredentialFields, filled } from "./fields";
import type { IntegrationLabels } from "./labels";

export interface CredentialsDialogProps {
  api: IntegrationApi;
  workspaceId: string;
  connection: Connection;
  provider: Provider;
  labels: IntegrationLabels;
  open: boolean;
  onClose: () => void;
  onUpdated: (c: Connection) => void;
}

/** Overwrites the credentials of a connection. The old ones are never shown: the secret fields start empty. */
export function CredentialsDialog({ open, onClose, ...rest }: CredentialsDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()} title={rest.labels.credentialsDialog.title(rest.connection.label || rest.connection.providerName)} description={rest.labels.credentialsDialog.hint}>
      <CredentialsForm {...rest} onClose={onClose} />
    </ResponsiveDialog>
  );
}

function CredentialsForm({ api, workspaceId, connection, provider, labels, onClose, onUpdated }: Omit<CredentialsDialogProps, "open">) {
  const act = useAction();
  // the parameters that are not secret show what is stored; the secrets are empty
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(provider.fields.filter((f) => !f.secret).map((f) => [f.key, connection.params[f.key] ?? ""])));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sent = filled(values);
    setValues((cur) => Object.fromEntries(provider.fields.filter((f) => !f.secret).map((f) => [f.key, cur[f.key] ?? ""])));
    const c = await act.run(() => api.updateConnection(workspaceId, connection.id, { values: sent }), labels.credentialsDialog.updated);
    if (c) {
      onUpdated(c);
      onClose();
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" autoComplete="off">
      <ErrorAlert error={act.error} />
      <CredentialFields fields={provider.fields} values={values} onChange={(k, v) => setValues((cur) => ({ ...cur, [k]: v }))} />
      <Actions>
        <Button type="submit" busy={act.busy} disabled={!complete(provider.fields, values)}>
          {labels.credentialsDialog.submit}
        </Button>
      </Actions>
    </form>
  );
}
