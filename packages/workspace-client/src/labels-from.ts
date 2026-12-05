import type { WorkspaceLabels } from "./labels";

/** The translator an app passes: the `t` of i18next fits (loose on purpose: the overloads of i18next's own `t` are not assignable to a narrower signature). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LabelTranslator = (...args: any[]) => unknown;

/**
 * The texts of the screens of this package from the translations of an app, which keep the same keys (`workspace.*` and the
 * `common.*` of the dialogs): the apps differ in their language files only, not in how they fill the labels.
 */
export function workspaceLabels(translate: LabelTranslator): WorkspaceLabels {
  const t = (key: string, options?: Record<string, unknown>): string => String(translate(key, options));
  return {
    confirm: { title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") },
    roles: { owner: t("workspace.roles.owner"), admin: t("workspace.roles.admin"), member: t("workspace.roles.member") },
    inviteStatus: { pending: t("workspace.status.pending"), accepted: t("workspace.status.accepted"), revoked: t("workspace.status.revoked"), expired: t("workspace.status.expired") },
    settings: {
      title: t("workspace.title"),
      nameLabel: t("workspace.nameLabel"),
      rename: t("workspace.rename"),
      renamed: t("workspace.renamed"),
      leave: t("workspace.leave"),
      leaveConfirm: t("workspace.leaveConfirm"),
      delete: t("workspace.delete"),
      deleteConfirm: t("workspace.deleteConfirm"),
      personalHint: t("workspace.personalHint"),
    },
    reset: {
      title: t("workspace.reset.title"),
      hint: t("workspace.reset.hint"),
      button: t("workspace.reset.button"),
      dialogTitle: t("workspace.reset.dialogTitle"),
      dialogDescription: t("workspace.reset.dialogDescription"),
      inputLabel: t("workspace.reset.inputLabel"),
      confirm: t("workspace.reset.confirm"),
      done: t("workspace.reset.done"),
    },
    members: {
      title: t("workspace.members"),
      member: t("workspace.member"),
      email: t("workspace.email"),
      role: t("workspace.role"),
      actions: t("common.actions"),
      makeOwner: t("workspace.makeOwner"),
      makeOwnerConfirm: (name) => t("workspace.makeOwnerConfirm", { name }),
      remove: t("workspace.remove"),
      removeConfirm: (name) => t("workspace.removeConfirm", { name }),
    },
    invites: {
      title: t("workspace.invite.title"),
      hint: t("workspace.invite.hint"),
      emailLabel: t("workspace.invite.emailLabel"),
      emailHint: t("workspace.invite.emailHint"),
      roleLabel: t("workspace.role"),
      create: t("workspace.invite.create"),
      created: t("workspace.invite.created"),
      createdSent: (email) => t("workspace.invite.createdSent", { email }),
      linkLabel: t("workspace.invite.linkLabel"),
      linkOnce: t("workspace.invite.linkOnce"),
      copy: t("workspace.invite.copy"),
      copied: t("workspace.invite.copied"),
      pending: t("workspace.invite.pending"),
      anyone: t("workspace.invite.anyone"),
      expires: t("workspace.invite.expires"),
      revoke: t("workspace.invite.revoke"),
      revokeConfirm: t("workspace.invite.revokeConfirm"),
      resend: t("workspace.invite.resend"),
      resent: t("workspace.invite.resent"),
      none: t("workspace.invite.none"),
    },
    join: { joining: t("workspace.join.joining"), joined: (name) => t("workspace.join.joined", { name }), failed: t("workspace.join.failed"), open: t("workspace.join.open") },
    create: { title: t("workspace.create.title"), nameLabel: t("workspace.create.nameLabel"), submit: t("workspace.create.submit") },
    switcher: { switch: t("workspace.switch"), personal: t("workspace.personal"), families: t("workspace.families"), create: t("workspace.newFamily") },
    personalName: t("workspace.personalName"),
  };
}
