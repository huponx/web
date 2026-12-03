import { Actions, Button, Checkbox, ErrorAlert, Label, ResponsiveDialog, useAction } from "@huponx/ui-kit";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import type { Connection, IntegrationApi } from "./api";
import type { Consumer, ConsumerSettingsSlot } from "./connect-dialog";
import type { IntegrationLabels } from "./labels";

export interface SettingsDialogProps {
  api: IntegrationApi;
  workspaceId: string;
  connection: Connection;
  labels: IntegrationLabels;
  consumers: Consumer[];
  consumerSettings?: ConsumerSettingsSlot;
  /** Settings of a consumer that has none stored (what the app proposes when it is ticked). */
  consumerDefaults?: Record<string, Record<string, unknown>>;
  open: boolean;
  onClose: () => void;
  onUpdated: (c: Connection) => void;
}

/** The apps that read the records of a connection and their settings, changed after the account was linked. */
export function SettingsDialog({ open, onClose, ...rest }: SettingsDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()} title={rest.labels.settingsDialog.title(rest.connection.label || rest.connection.providerName)} description={rest.labels.settingsDialog.hint}>
      <SettingsForm {...rest} onClose={onClose} />
    </ResponsiveDialog>
  );
}

function stored(json: string): Record<string, Record<string, unknown>> {
  try {
    const v: unknown = JSON.parse(json || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, Record<string, unknown>>) : {};
  } catch {
    return {};
  }
}

function SettingsForm({ api, workspaceId, connection, labels, consumers, consumerSettings, consumerDefaults, onClose, onUpdated }: Omit<SettingsDialogProps, "open">) {
  const act = useAction();
  const prefix = useId();
  const [checked, setChecked] = useState<string[]>(() => connection.consumers);
  const [settings, setSettings] = useState<Record<string, Record<string, unknown>>>(() => ({ ...consumerDefaults, ...stored(connection.consumerSettingsJson) }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const withSettings = Object.fromEntries(checked.filter((c) => Object.keys(settings[c] ?? {}).length > 0).map((c) => [c, settings[c]]));
    const c = await act.run(
      // both always go together: the service clears the settings of an app that is no longer ticked
      () => api.updateConnection(workspaceId, connection.id, { consumers: checked, consumerSettingsJson: JSON.stringify(withSettings) }),
      labels.settingsDialog.updated,
    );
    if (c) {
      onUpdated(c);
      onClose();
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
      <ErrorAlert error={act.error} />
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
      <Actions>
        <Button type="submit" busy={act.busy}>
          {labels.settingsDialog.submit}
        </Button>
      </Actions>
    </form>
  );
}
