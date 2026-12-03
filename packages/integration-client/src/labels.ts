import type { ConfirmLabels } from "@huponx/ui-kit";
import type { ConnectionStatus } from "./api";

/** Every text of the screens of this package: the app passes them translated (the package has no i18n). */
export interface IntegrationLabels {
  confirm: ConfirmLabels;
  title: string;
  hint: string;
  empty: string;
  connect: string;
  columns: { connection: string; status: string; lastSync: string; lastOk: string; actions: string };
  status: Record<ConnectionStatus, string>;
  never: string;
  /** The text of a stable error reason of the service (the reason itself when the app has none). */
  errorReason: (reason: string) => string;
  lastError: (reasonText: string) => string;
  sync: string;
  synced: string;
  pause: string;
  resume: string;
  paused: string;
  resumed: string;
  updatePassword: string;
  settings: string;
  enterCode: string;
  remove: string;
  removeConfirm: (name: string) => string;
  removed: string;
  connectDialog: {
    title: string;
    provider: string;
    choose: string;
    noProviders: string;
    label: string;
    secretHint: string;
    consumers: string;
    submit: string;
    created: string;
  };
  credentialsDialog: { title: (name: string) => string; hint: string; submit: string; updated: string };
  settingsDialog: { title: (name: string) => string; hint: string; submit: string; updated: string };
  resumeDialog: { title: (name: string) => string; hint: string; submit: string; done: string; until: (time: string) => string };
}

export const defaultLabels: IntegrationLabels = {
  confirm: { title: "Are you sure?", confirm: "Confirm", cancel: "Cancel", close: "Close" },
  title: "Integrations",
  hint: "Link your accounts at providers to pull their data in automatically.",
  empty: "No account is linked yet.",
  connect: "Connect an account",
  columns: { connection: "Account", status: "Status", lastSync: "Last sync", lastOk: "Last success", actions: "Actions" },
  status: { active: "Active", paused: "Paused", error: "Error", action_required: "Action required" },
  never: "Never",
  errorReason: (r) => r,
  lastError: (r) => `Last error: ${r}`,
  sync: "Sync now",
  synced: "The sync is scheduled.",
  pause: "Pause",
  resume: "Resume",
  paused: "Paused.",
  resumed: "Resumed.",
  updatePassword: "Update password",
  settings: "Settings",
  enterCode: "Enter the code",
  remove: "Delete",
  removeConfirm: (n) => `Delete ${n}? Its credentials and imported records are deleted and the sync stops.`,
  removed: "Deleted.",
  connectDialog: {
    title: "Connect an account",
    provider: "Provider",
    choose: "Choose a provider",
    noProviders: "No provider is available.",
    label: "Name",
    secretHint: "Passwords are stored encrypted and are never shown again.",
    consumers: "Use the data in",
    submit: "Connect",
    created: "The account is connected.",
  },
  credentialsDialog: {
    title: (n) => `Update the password of ${n}`,
    hint: "The new credentials replace the old ones. The old ones are never shown.",
    submit: "Update",
    updated: "The credentials were updated.",
  },
  settingsDialog: {
    title: (n) => `Settings of ${n}`,
    hint: "Choose which apps use the data of this account, and how.",
    submit: "Save",
    updated: "The settings were saved.",
  },
  resumeDialog: {
    title: (n) => `Code for ${n}`,
    hint: "The provider asked for a code to let this account in. It is sent to the provider and not stored.",
    submit: "Send the code",
    done: "The code was accepted.",
    until: (time) => `You can answer until ${time}.`,
  },
};
