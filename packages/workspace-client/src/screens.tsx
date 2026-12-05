import { ActionLabel, Actions, Badge, Button, DataTable, DeleteCard, DoneAlert, ErrorAlert, iconTone, Loading, ResponsiveDialog, ROW_ACTION, SelectField, TextField, tone, TypeToConfirmDialog, useAction, useConfirm, useLoad } from "@huponx/ui-kit";
import { Check, Copy, Crown, LogOut, RefreshCw, Trash2, UserMinus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Invite, Member, Role, Workspace, WorkspaceApi } from "./api";
import type { WorkspaceLabels } from "./labels";

export interface WorkspaceSettingsProps {
  api: WorkspaceApi;
  workspace: Workspace;
  /** The id of the signed-in user (to tell the own row). */
  userId: string;
  labels: WorkspaceLabels;
  /** After a rename, a leave or a delete: the app reloads the list (and leaves the workspace when it is gone). */
  onChanged: (what: "renamed" | "left" | "deleted" | "reset") => void;
}

const manage = (r: Role) => r === "owner" || r === "admin";

/** Members, invitations, rename, leave and delete of one workspace; only what the role may do is offered. */
export function WorkspaceSettings({ api, workspace, userId, labels, onChanged }: WorkspaceSettingsProps) {
  const family = workspace.kind === "family";
  const members = useLoad(() => (family ? api.members(workspace.id) : Promise.resolve<Member[]>([])), [api, workspace.id, family]);
  const invites = useLoad(() => (family && manage(workspace.role) ? api.invites(workspace.id) : Promise.resolve<Invite[]>([])), [api, workspace.id, family, workspace.role]);
  const act = useAction();
  const { confirm, dialog } = useConfirm(labels.confirm);
  const [name, setName] = useState(workspace.name);
  const [inviteLink, setInviteLink] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  useEffect(() => setName(workspace.name), [workspace.name]);

  async function rename(e: FormEvent) {
    e.preventDefault();
    if ((await act.run(() => api.rename(workspace.id, name.trim()), labels.settings.renamed)) !== undefined) onChanged("renamed");
  }
  async function leave() {
    if (!(await confirm({ message: labels.settings.leaveConfirm, confirmLabel: labels.settings.leave }))) return;
    if ((await act.run(() => api.leave(workspace.id))) !== undefined) onChanged("left");
  }
  async function del() {
    if (!(await confirm({ message: labels.settings.deleteConfirm, confirmLabel: labels.settings.delete }))) return;
    if ((await act.run(() => api.remove(workspace.id))) !== undefined) onChanged("deleted");
  }
  async function reset() {
    if ((await act.run(() => api.reset(workspace.id, "RESET"), labels.reset.done)) !== undefined) {
      setResetOpen(false);
      onChanged("reset");
    }
  }
  const who = (m: Member) => m.displayName || m.email;

  if (!family) {
    return (
      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">{labels.settings.personalHint}</p>
        {/* only the owner of a personal workspace may start it again; the server checks the role, the kind and the word */}
        {workspace.role === "owner" ? (
          <>
            <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
            <DeleteCard title={labels.reset.title} description={labels.reset.hint} label={labels.reset.button} onDelete={() => setResetOpen(true)} />
            <TypeToConfirmDialog
              open={resetOpen}
              onOpenChange={setResetOpen}
              title={labels.reset.dialogTitle}
              description={labels.reset.dialogDescription}
              phrase="RESET"
              inputLabel={labels.reset.inputLabel}
              confirmLabel={labels.reset.confirm}
              cancelLabel={labels.confirm.cancel}
              onConfirm={() => void reset()}
              busy={act.busy}
              error={act.error}
            />
          </>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {dialog}
      <ErrorAlert error={act.error} />
      <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>

      {manage(workspace.role) ? (
        <form onSubmit={(e) => void rename(e)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-80">
            <TextField label={labels.settings.nameLabel} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </div>
          <Button type="submit" busy={act.busy} disabled={name.trim() === "" || name.trim() === workspace.name}>
            {labels.settings.rename}
          </Button>
        </form>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{labels.members.title}</h2>
        {members.loading ? <Loading /> : <ErrorAlert error={members.error} />}
        <DataTable
          rows={members.data ?? []}
          rowKey={(m) => m.userId}
          columns={[
            {
              header: labels.members.member,
              cell: (m) => (
                <span className="flex flex-col">
                  <span className="font-medium">{who(m)}</span>
                  {m.displayName ? <span className="text-xs text-muted-foreground">{m.email}</span> : null}
                </span>
              ),
            },
            {
              header: labels.members.role,
              cell: (m) =>
                workspace.role === "owner" && m.role !== "owner" ? (
                  <SelectField
                    label={labels.members.role}
                    value={m.role}
                    onValueChange={(v) => void act.run(() => api.setRole(workspace.id, m.userId, v as "admin" | "member")).then(members.reload)}
                    options={[
                      { value: "admin", label: labels.roles.admin },
                      { value: "member", label: labels.roles.member },
                    ]}
                  />
                ) : (
                  <Badge variant={m.role === "owner" ? "default" : "secondary"}>{labels.roles[m.role]}</Badge>
                ),
            },
            {
              header: <span className="sr-only">{labels.members.actions}</span>,
              className: "text-right",
              cell: (m) =>
                m.userId === userId || m.role === "owner" ? null : (
                  <Actions>
                    {workspace.role === "owner" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={`${ROW_ACTION} ${tone.revert}`}
                        onClick={async () => {
                          if (!(await confirm({ message: labels.members.makeOwnerConfirm(who(m)), confirmLabel: labels.members.makeOwner, destructive: false }))) return;
                          if ((await act.run(() => api.makeOwner(workspace.id, m.userId))) !== undefined) onChanged("renamed");
                        }}
                      >
                        <ActionLabel icon={Crown}>{labels.members.makeOwner}</ActionLabel>
                      </Button>
                    ) : null}
                    {workspace.role === "owner" || (workspace.role === "admin" && m.role === "member") ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={`${ROW_ACTION} ${tone.danger}`}
                        onClick={async () => {
                          if (!(await confirm({ message: labels.members.removeConfirm(who(m)), confirmLabel: labels.members.remove }))) return;
                          if ((await act.run(() => api.removeMember(workspace.id, m.userId))) !== undefined) members.reload();
                        }}
                      >
                        <ActionLabel icon={UserMinus}>{labels.members.remove}</ActionLabel>
                      </Button>
                    ) : null}
                  </Actions>
                ),
            },
          ]}
        />
      </section>

      {manage(workspace.role) ? (
        <>
          <InviteForm api={api} workspace={workspace} labels={labels} link={inviteLink} setLink={setInviteLink} onCreated={invites.reload} />
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{labels.invites.pending}</h2>
            <ErrorAlert error={invites.error} />
            <DataTable
              empty={labels.invites.none}
              rows={invites.data ?? []}
              rowKey={(i) => i.id}
              columns={[
                { header: labels.members.email, cell: (i) => i.email || <span className="text-muted-foreground">{labels.invites.anyone}</span> },
                { header: labels.members.role, cell: (i) => labels.roles[i.role] },
                {
                  header: "",
                  cell: (i) => <Badge variant={i.status === "pending" ? "warning" : i.status === "accepted" ? "success" : "secondary"}>{labels.inviteStatus[i.status]}</Badge>,
                },
                {
                  header: <span className="sr-only">{labels.members.actions}</span>,
                  className: "text-right",
                  cell: (i) =>
                    i.status !== "pending" ? null : (
                      <Actions>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={`${ROW_ACTION} ${tone.edit}`}
                          onClick={async () => {
                            const r = await act.run(() => api.resendInvite(workspace.id, i.id), labels.invites.resent);
                            if (r) setInviteLink(r.link);
                            invites.reload();
                          }}
                        >
                          <ActionLabel icon={RefreshCw}>{labels.invites.resend}</ActionLabel>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className={`${ROW_ACTION} ${tone.danger}`}
                          onClick={async () => {
                            if (!(await confirm({ message: labels.invites.revokeConfirm, confirmLabel: labels.invites.revoke }))) return;
                            if ((await act.run(() => api.revokeInvite(workspace.id, i.id))) !== undefined) invites.reload();
                          }}
                        >
                          <ActionLabel icon={X}>{labels.invites.revoke}</ActionLabel>
                        </Button>
                      </Actions>
                    ),
                },
              ]}
            />
          </section>
        </>
      ) : null}

      <Actions className="flex-nowrap border-t pt-4 sm:flex-wrap [&>button]:min-w-0 [&>button]:flex-1 sm:[&>button]:flex-none">
        {workspace.role !== "owner" || workspace.memberCount <= 1 ? (
          <Button variant="outline" onClick={() => void leave()} busy={act.busy}>
            <LogOut aria-hidden="true" />
            {labels.settings.leave}
          </Button>
        ) : null}
        {workspace.role === "owner" ? (
          <Button variant="destructive" onClick={() => void del()} busy={act.busy}>
            <Trash2 aria-hidden="true" />
            {labels.settings.delete}
          </Button>
        ) : null}
      </Actions>
    </div>
  );
}

/** `link` is the link of the invitation just created or resent (shown once: the server keeps only its hash). */
function InviteForm({ api, workspace, labels, link, setLink, onCreated }: { api: WorkspaceApi; workspace: Workspace; labels: WorkspaceLabels; link: string; setLink: (l: string) => void; onCreated: () => void }) {
  const act = useAction();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const sent = email.trim();
    const r = await act.run(() => api.createInvite(workspace.id, role, sent || undefined), sent ? labels.invites.createdSent(sent) : labels.invites.created);
    if (r) {
      setLink(r.link);
      setEmail("");
      onCreated();
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // the field is selectable: the user can copy by hand
    }
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{labels.invites.title}</h2>
      <p className="text-sm text-muted-foreground">{labels.invites.hint}</p>
      <ErrorAlert error={act.error} />
      <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
      <form onSubmit={(e) => void submit(e)} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <TextField label={labels.invites.emailLabel} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <SelectField
          label={labels.invites.roleLabel}
          value={role}
          onValueChange={(v) => setRole(v as "admin" | "member")}
          options={[{ value: "member", label: labels.roles.member }, ...(workspace.role === "owner" ? [{ value: "admin", label: labels.roles.admin }] : [])]}
        />
        <Button type="submit" busy={act.busy}>
          {labels.invites.create}
        </Button>
      </form>
      <p className="-mt-1 text-xs text-muted-foreground">{labels.invites.emailHint}</p>
      {link ? (
        <div className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3">
          <TextField label={labels.invites.linkLabel} hint={labels.invites.linkOnce} value={link} readOnly clearable={false} onFocus={(e) => e.currentTarget.select()} />
          <Actions>
            <Button variant="outline" size="sm" onClick={() => void copy()}>
              {copied ? <Check aria-hidden="true" className={iconTone.ok} /> : <Copy aria-hidden="true" className={iconTone.copy} />}
              {copied ? labels.invites.copied : labels.invites.copy}
            </Button>
          </Actions>
        </div>
      ) : null}
    </section>
  );
}

export interface JoinWorkspaceProps {
  api: WorkspaceApi;
  token: string;
  labels: WorkspaceLabels;
  /** The workspace joined: the app opens it. */
  onJoined: (w: Workspace) => void;
}

/** What opens from an invitation link: accepts it and says what happened. */
export function JoinWorkspace({ api, token, labels, onJoined }: JoinWorkspaceProps) {
  // one request per token even when React runs the effect twice (StrictMode) or the page renders again
  const sent = useRef<{ token: string; promise: Promise<Workspace> }>();
  const r = useLoad(() => {
    if (sent.current?.token !== token) sent.current = { token, promise: api.acceptInvite(token) };
    return sent.current.promise;
  }, [api, token]);
  if (r.error !== undefined) {
    return <p role="alert">{labels.join.failed}</p>;
  }
  if (!r.data) return <Loading label={labels.join.joining} />;
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status">{labels.join.joined(r.data.name)}</p>
      <Button onClick={() => onJoined(r.data!)}>{labels.join.open}</Button>
    </div>
  );
}

export interface CreateFamilyDialogProps {
  api: WorkspaceApi;
  labels: WorkspaceLabels;
  open: boolean;
  onClose: () => void;
  onCreated: (w: Workspace) => void;
}

/** Asks for the name of a new family workspace. */
export function CreateFamilyDialog({ api, labels, open, onClose, onCreated }: CreateFamilyDialogProps) {
  const act = useAction();
  const [name, setName] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const w = await act.run(() => api.create(name.trim()));
    if (w) {
      setName("");
      onCreated(w);
    }
  }
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()} title={labels.create.title}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextField label={labels.create.nameLabel} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={name.trim() === ""}>
            {labels.create.submit}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
