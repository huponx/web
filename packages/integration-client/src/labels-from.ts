import type { IntegrationLabels } from "./labels";

/** The translator an app passes: the `t` of i18next fits (loose on purpose, as in workspace-client). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LabelTranslator = (...args: any[]) => unknown;

/**
 * The texts of the screens of this package from the translations of an app, which keep the same keys (`integration.*` and the
 * `common.*` of the dialogs). `integration.reason.<code>` translates the reasons of the service; a missing one shows the code.
 */
export function integrationLabels(translate: LabelTranslator): IntegrationLabels {
  const t = (key: string, options?: Record<string, unknown>): string => String(translate(key, options));
  return {
    confirm: { title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") },
    title: t("integration.title"),
    hint: t("integration.hint"),
    empty: t("integration.empty"),
    connect: t("integration.connect"),
    columns: { connection: t("integration.columns.connection"), status: t("integration.columns.status"), lastSync: t("integration.columns.lastSync"), lastOk: t("integration.columns.lastOk"), actions: t("common.actions") },
    status: { active: t("integration.status.active"), paused: t("integration.status.paused"), error: t("integration.status.error"), action_required: t("integration.status.action_required") },
    never: t("integration.never"),
    errorReason: (reason) => t(`integration.reason.${reason}`, { defaultValue: reason }),
    lastError: (reason) => t("integration.lastError", { reason }),
    sync: t("integration.sync"),
    synced: t("integration.synced"),
    pause: t("integration.pause"),
    resume: t("integration.resume"),
    paused: t("integration.paused"),
    resumed: t("integration.resumed"),
    updatePassword: t("integration.updatePassword"),
    settings: t("integration.settings"),
    enterCode: t("integration.enterCode"),
    remove: t("integration.remove"),
    removeConfirm: (name) => t("integration.removeConfirm", { name }),
    removed: t("integration.removed"),
    connectDialog: {
      title: t("integration.connectDialog.title"),
      provider: t("integration.connectDialog.provider"),
      choose: t("integration.connectDialog.choose"),
      noProviders: t("integration.connectDialog.noProviders"),
      label: t("integration.connectDialog.label"),
      secretHint: t("integration.connectDialog.secretHint"),
      consumers: t("integration.connectDialog.consumers"),
      submit: t("integration.connectDialog.submit"),
      created: t("integration.connectDialog.created"),
    },
    credentialsDialog: {
      title: (name) => t("integration.credentialsDialog.title", { name }),
      hint: t("integration.credentialsDialog.hint"),
      submit: t("integration.credentialsDialog.submit"),
      updated: t("integration.credentialsDialog.updated"),
    },
    resumeDialog: {
      title: (name) => t("integration.resumeDialog.title", { name }),
      hint: t("integration.resumeDialog.hint"),
      submit: t("integration.resumeDialog.submit"),
      done: t("integration.resumeDialog.done"),
      until: (time) => t("integration.resumeDialog.until", { time }),
    },
    settingsDialog: {
      title: (name) => t("integration.settingsDialog.title", { name }),
      hint: t("integration.settingsDialog.hint"),
      submit: t("integration.settingsDialog.submit"),
      updated: t("integration.settingsDialog.updated"),
    },
  };
}
