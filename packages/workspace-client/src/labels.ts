import type { ConfirmLabels } from "@huponx/ui-kit";

/** Every text of the screens of this package: the app passes them translated (the package has no i18n). */
export interface WorkspaceLabels {
  confirm: ConfirmLabels;
  roles: { owner: string; admin: string; member: string };
  inviteStatus: { pending: string; accepted: string; revoked: string; expired: string };
  settings: {
    title: string;
    nameLabel: string;
    rename: string;
    renamed: string;
    leave: string;
    leaveConfirm: string;
    delete: string;
    deleteConfirm: string;
    personalHint: string;
  };
  /** The reset of a personal workspace (owner only). */
  reset: { title: string; hint: string; button: string; dialogTitle: string; dialogDescription: string; inputLabel: string; confirm: string; done: string };
  members: {
    title: string;
    member: string;
    email: string;
    role: string;
    actions: string;
    makeOwner: string;
    makeOwnerConfirm: (name: string) => string;
    remove: string;
    removeConfirm: (name: string) => string;
  };
  invites: {
    title: string;
    hint: string;
    emailLabel: string;
    emailHint: string;
    roleLabel: string;
    create: string;
    created: string;
    createdSent: (email: string) => string;
    linkLabel: string;
    linkOnce: string;
    copy: string;
    copied: string;
    pending: string;
    anyone: string;
    expires: string;
    revoke: string;
    revokeConfirm: string;
    resend: string;
    resent: string;
    none: string;
  };
  join: { joining: string; joined: (name: string) => string; failed: string; open: string };
  create: { title: string; nameLabel: string; submit: string };
  switcher: { switch: string; personal: string; families: string; create: string };
  /** The name shown for the personal workspace (it has none of its own). */
  personalName: string;
}

export const defaultLabels: WorkspaceLabels = {
  confirm: { title: "Are you sure?", confirm: "Confirm", cancel: "Cancel", close: "Close" },
  roles: { owner: "Owner", admin: "Admin", member: "Member" },
  inviteStatus: { pending: "Pending", accepted: "Accepted", revoked: "Revoked", expired: "Expired" },
  settings: {
    title: "Workspace",
    nameLabel: "Name",
    rename: "Rename",
    renamed: "Renamed.",
    leave: "Leave workspace",
    leaveConfirm: "You will lose access to this workspace and its data.",
    delete: "Delete workspace",
    deleteConfirm: "This deletes the workspace and everything in it for every member. It cannot be undone.",
    personalHint: "Your personal workspace is yours alone: it cannot be shared or deleted.",
  },
  reset: {
    title: "Reset data",
    hint: "Start this workspace again from nothing. All your Money data, bills, recurring bills and integration connections are deleted. The workspace itself and your login stay. This cannot be undone.",
    button: "Reset data",
    dialogTitle: "Reset all data?",
    dialogDescription: "This deletes your Money data, your bills and your integration connections for good. It cannot be undone.",
    inputLabel: "Type RESET to confirm",
    confirm: "Reset everything",
    done: "Your data was reset.",
  },
  members: {
    title: "Members",
    member: "Member",
    email: "Email",
    role: "Role",
    actions: "Actions",
    makeOwner: "Make owner",
    makeOwnerConfirm: (n) => `Make ${n} the owner? You become an admin.`,
    remove: "Remove",
    removeConfirm: (n) => `Remove ${n} from the workspace?`,
  },
  invites: {
    title: "Invite someone",
    hint: "With an email the invitation is sent to it and only the account with that email can accept it. Without one you get a link that any signed-in person can use once.",
    emailLabel: "Email (optional)",
    emailHint: "Leave empty to get a link to share yourself.",
    roleLabel: "Role",
    create: "Create invitation",
    created: "Invitation created.",
    createdSent: (e) => `Invitation sent to ${e}.`,
    linkLabel: "Invitation link",
    linkOnce: "Shown once: copy it now.",
    copy: "Copy link",
    copied: "Copied",
    pending: "Invitations",
    anyone: "Anyone with the link",
    expires: "Expires",
    revoke: "Revoke",
    revokeConfirm: "Revoke this invitation? The link stops working.",
    resend: "Resend",
    resent: "A new link was created.",
    none: "No invitations.",
  },
  join: { joining: "Joining…", joined: (n) => `You joined ${n}.`, failed: "This invitation is not available for your account.", open: "Open workspace" },
  create: { title: "New family workspace", nameLabel: "Name", submit: "Create" },
  switcher: { switch: "Switch workspace", personal: "Personal", families: "Families", create: "New family" },
  personalName: "Personal",
};
