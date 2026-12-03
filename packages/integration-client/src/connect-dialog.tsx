import { Actions, Button, Checkbox, ErrorAlert, Label, ResponsiveDialog, SelectField, TextField, useAction } from "@huponx/ui-kit";
import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Connection, IntegrationApi, Provider } from "./api";
import { complete, CredentialFields, filled } from "./fields";
import type { IntegrationLabels } from "./labels";

/** An app that may read the records of a connection (its id is what the service stores in `consumers`). */
export interface Consumer {
  id: string;
  label: string;
}

/** What an app draws for one consumer: its settings (a JSON object) and how they change. */
export type ConsumerSettingsSlot = (consumer: string, value: Record<string, unknown>, onChange: (value: Record<string, unknown>) => void) => ReactNode;

export interface ConnectDialogProps {
  api: IntegrationApi;
  workspaceId: string;
  providers: Provider[];
  labels: IntegrationLabels;
  /** The apps the user may share the data with; all are checked at first. */
  consumers: Consumer[];
  /** Settings of each consumer when the dialog opens (`{bill: {direction: "payable"}}`). */
  consumerDefaults?: Record<string, Record<string, unknown>>;
  /** Rendered under the checkbox of each checked consumer. */
  consumerSettings?: ConsumerSettingsSlot;
  open: boolean;
  onClose: () => void;
  onCreated: (c: Connection) => void;
}

/** Link an account: provider, name, the credential form of the provider, the consumers and their settings. */
export function ConnectDialog({ open, onClose, ...rest }: ConnectDialogProps) {
  // the form is mounted only while the dialog is open: closing it drops everything typed, passwords included
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()} title={rest.labels.connectDialog.title}>
      <ConnectForm {...rest} onClose={onClose} />
    </ResponsiveDialog>
  );
}

function ConnectForm({ api, workspaceId, providers, labels, consumers, consumerDefaults, consumerSettings, onClose, onCreated }: Omit<ConnectDialogProps, "open">) {
  const act = useAction();
  const [providerId, setProviderId] = useState("");
  const [name, setName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<string[]>(() => consumers.map((c) => c.id));
  const [settings, setSettings] = useState<Record<string, Record<string, unknown>>>(() => ({ ...consumerDefaults }));
  const prefix = useId();
  const provider = providers.find((p) => p.id === providerId);
  const ready = !!provider && complete(provider.fields, values);

  function choose(id: string) {
    setProviderId(id);
    setValues({}); // another provider, another form: nothing typed for the previous one is kept
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!provider) return;
    const sent = filled(values);
    const withSettings = Object.fromEntries(checked.filter((c) => Object.keys(settings[c] ?? {}).length > 0).map((c) => [c, settings[c]]));
    // the secrets leave the state at once, whatever the answer
    setValues((cur) => Object.fromEntries(provider.fields.filter((f) => !f.secret).map((f) => [f.key, cur[f.key] ?? ""])));
    const c = await act.run(() =>
      api.createConnection(workspaceId, {
        providerId: provider.id,
        label: name.trim() || provider.name,
        values: sent,
        consumers: checked,
        consumerSettingsJson: Object.keys(withSettings).length > 0 ? JSON.stringify(withSettings) : "",
      }),
    );
    if (c) {
      onCreated(c);
      onClose();
    }
  }

  if (providers.length === 0) return <p className="text-sm text-muted-foreground">{labels.connectDialog.noProviders}</p>;
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" autoComplete="off">
      <ErrorAlert error={act.error} />
      <SelectField label={labels.connectDialog.provider} value={providerId} onValueChange={choose} options={providers.map((p) => ({ value: p.id, label: p.name }))} />
      {provider ? (
        <>
          <TextField label={labels.connectDialog.label} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder={provider.name} autoComplete="off" clearable={false} />
          <CredentialFields fields={provider.fields} values={values} onChange={(k, v) => setValues((cur) => ({ ...cur, [k]: v }))} />
          {provider.fields.some((f) => f.secret) ? <p className="text-xs text-muted-foreground">{labels.connectDialog.secretHint}</p> : null}
        </>
      ) : null}
      {consumers.length > 0 ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">{labels.connectDialog.consumers}</legend>
          {consumers.map((c) => {
            const on = checked.includes(c.id);
            return (
              <div key={c.id} className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Checkbox id={`${prefix}-${c.id}`} checked={on} onCheckedChange={(v) => setChecked((cur) => (v === true ? [...cur, c.id] : cur.filter((x) => x !== c.id)))} />
                  <Label htmlFor={`${prefix}-${c.id}`}>{c.label}</Label>
                </div>
                {on && consumerSettings ? <div className="flex flex-col gap-3 border-l pl-4">{consumerSettings(c.id, settings[c.id] ?? {}, (v) => setSettings((cur) => ({ ...cur, [c.id]: v })))}</div> : null}
              </div>
            );
          })}
        </fieldset>
      ) : null}
      <Actions>
        <Button type="submit" busy={act.busy} disabled={!ready}>
          {labels.connectDialog.submit}
        </Button>
      </Actions>
    </form>
  );
}
