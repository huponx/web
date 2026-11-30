import { Can, useAuth } from "@huponx/auth-client";
import { Badge, Button, Card, CardContent, cn, iconTone, SplitButton, useAction, useFlash, useLoad, usePaged } from "@huponx/ui-kit";
import { Check, X, ChevronDown, ChevronUp, KeyRound, Plus, ShieldCheck, UserCheck, UserMinus, UserRoundCheck, UserX, Users as UsersIcon, Clock, LogIn, Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { statusOf, useIdentity } from "../api";
import type { User, UserFilter, UserStats } from "../api";
import { useConfirm } from "../components/ConfirmDialog";
import { formatDate, formatDateTime } from "../lib/date";

import { ActionLabel, Actions, BadgeList, DataTable, DoneAlert, ErrorAlert, LoadMore, Loading, PageTitle, ROW_ACTION, SelectField, TextField } from "../components/common";
import { ROUTES } from "../authz";

const ALL = "all"; // Radix Select has no empty value
const n = (v: string | undefined) => Number(v ?? 0);

/** Counts of all users: by status, MFA and activity. */
function Stats() {
  const { t } = useTranslation();
  const api = useIdentity();
  const stats = useLoad(() => api.getUserStats(), [api]);
  const [expanded, setExpanded] = useState(false);
  if (stats.error) return <ErrorAlert error={stats.error} />;
  const s: UserStats | undefined = stats.data;
  if (!s) return <Loading />;
  const items = [
    { key: "total", icon: UsersIcon, value: n(s.total) },
    { key: "active", icon: UserCheck, value: n(s.active) },
    { key: "pending", icon: Clock, value: n(s.pending) },
    { key: "awaitingApproval", icon: UserRoundCheck, value: n(s.awaitingApproval) },
    { key: "disabled", icon: UserX, value: n(s.disabled) },
    { key: "mfaEnabled", icon: ShieldCheck, value: n(s.mfaEnabled) },
    { key: "mfaEnforced", icon: KeyRound, value: n(s.mfaEnforced) },
    { key: "signedIn30d", icon: LogIn, value: n(s.signedIn30d) },
    { key: "neverSignedIn", icon: UserMinus, value: n(s.neverSignedIn) },
  ];
  // one line: the first four (the first two on a narrow screen); the icon at the right shows all of them.
  // Every card is always rendered: a hidden one has a row of 0 height (grid-template-rows 0fr -> 1fr), which animates
  // where display:none could not.
  const hiddenWhenCollapsed = (i: number) => (i >= 4 ? "grid-rows-[0fr] opacity-0" : i >= 2 ? "max-md:grid-rows-[0fr] max-md:opacity-0" : "");
  const Toggle = expanded ? ChevronUp : ChevronDown;
  return (
    <section aria-label={t("users.stats.title")} className="flex flex-col gap-1" data-testid="user-stats">
      <div className="grid grid-cols-2 gap-x-4 md:grid-cols-4">
        {items.map(({ key, icon: Icon, value }, i) => (
          <div
            key={key}
            aria-hidden={!expanded && i >= 2 ? true : undefined}
            className={cn(
              "grid grid-rows-[1fr] opacity-100 transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
              !expanded && hiddenWhenCollapsed(i),
            )}
          >
            {/* no padding on the clipping box: padding would keep a hidden row from collapsing to 0 */}
            <div className="min-h-0 overflow-hidden">
              <div className="relative ml-2 mt-3 mb-3">
                {/* the round badge sits on the top left corner of the card */}
                <span className="absolute -left-2 -top-3 z-10 flex size-10 items-center justify-center rounded-full border bg-popover shadow-md">
                  <Icon className={cn("size-4", STAT_TONE[key])} aria-hidden="true" />
                </span>
                <Card className="shadow-md">
                  <CardContent className="flex flex-col items-center gap-1 py-5 text-center">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{t(`users.stats.${key}`)}</span>
                    <span className="text-3xl font-semibold" data-testid={`stat-${key}`}>
                      {value}
                    </span>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="self-center"
        data-testid="stats-toggle"
        aria-expanded={expanded}
        aria-label={expanded ? t("users.stats.collapse") : t("users.stats.expand")}
        onClick={() => setExpanded((v) => !v)}
      >
        <Toggle aria-hidden="true" />
      </Button>
    </section>
  );
}

/** The colour of the icon of each count, the same as the badge of the status it counts. */
const STAT_TONE: Record<string, string> = {
  total: "text-sky-700 dark:text-sky-400",
  active: "text-emerald-700 dark:text-emerald-400",
  pending: "text-amber-700 dark:text-amber-400",
  awaitingApproval: "text-violet-700 dark:text-violet-400",
  disabled: "text-destructive",
  mfaEnabled: "text-emerald-700 dark:text-emerald-400",
  mfaEnforced: "text-amber-700 dark:text-amber-400",
  signedIn30d: "text-sky-700 dark:text-sky-400",
  neverSignedIn: "text-muted-foreground",
};

export function Users() {
  // set by the edit page after it deleted the account
  const deleted = useFlash<{ deleted?: string }>()?.deleted;
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? "en";
  const api = useIdentity();
  const { can } = useAuth();
  // the fields of the form, and the filter applied by Search
  // a link from the home page can open the list narrowed to a status (?status=pending)
  const urlStatus = useSearchParams()[0].get("status");
  const initial: UserFilter = urlStatus === "awaiting_approval" || urlStatus === "pending" || urlStatus === "active" || urlStatus === "disabled" ? { status: urlStatus } : {};
  const [draft, setDraft] = useState<UserFilter>(initial);
  const [search, setSearch] = useState<UserFilter>(initial);
  const searchKey = JSON.stringify(search);
  const roles = useLoad(() => (can(ROUTES.listRoles) ? api.listRoles() : Promise.resolve(undefined)), [api, can]);
  const set = (patch: UserFilter) => setDraft((d) => ({ ...d, ...patch }));
  const paged = usePaged(
    (token) => api.listUsers(search, token).then((r) => ({ items: r.users ?? [], next: r.nextPageToken ?? "" })),
    [api, searchKey],
  );
  // quick approve / reject of a row; the list reloads after it
  const decide = useAction();
  const { confirm, dialog } = useConfirm();
  async function approve(u: User) {
    if (await decide.run(async () => (await api.approveUser(u.id), true), t("users.account.approved"))) void paged.reload();
  }
  async function reject(u: User) {
    if (!(await confirm({ title: t("users.account.rejectTitle"), message: t("users.account.confirmReject", { email: u.email }), confirmLabel: t("users.account.reject") }))) return;
    if (await decide.run(async () => (await api.rejectUser(u.id), true), t("users.account.rejected"))) void paged.reload();
  }
  const first = { loading: paged.loading, error: paged.error, data: paged.items };
  const users = paged.items ?? [];

  return (
    <>
      <PageTitle
        actions={
          <>
            <Can route={ROUTES.createUser}>
              <Button asChild>
                <Link to="/users/new">
                  <Plus aria-hidden="true" />
                  {t("users.add")}
                </Link>
              </Button>
            </Can>
          </>
        }
      >
        {t("users.title")}
      </PageTitle>
      <Stats />
      <Card>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-col gap-3"
            onSubmit={(ev) => {
              ev.preventDefault();
              setSearch({ email: draft.email?.trim(), name: draft.name?.trim(), status: draft.status, role: draft.role });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField label={t("users.search.label")} value={draft.email ?? ""} onChange={(e) => set({ email: e.target.value })} onClear={() => set({ email: "" })} hint={t("users.search.hint")} />
              <TextField label={t("users.search.name")} value={draft.name ?? ""} onChange={(e) => set({ name: e.target.value })} onClear={() => set({ name: "" })} hint={t("users.search.nameHint")} />
              <SelectField
                label={t("users.search.status")}
                value={draft.status || ALL}
                onValueChange={(v) => set({ status: v === ALL ? "" : (v as UserFilter["status"]) })}
                options={[
                  { value: ALL, label: t("users.search.any") },
                  ...(["awaiting_approval", "pending", "active", "disabled"] as const).map((x) => ({ value: x, label: t(`users.status.${x}`) })),
                ]}
              />
              {roles.data ? (
                <SelectField
                  label={t("users.search.role")}
                  value={draft.role || ALL}
                  onValueChange={(v) => set({ role: v === ALL ? "" : v })}
                  options={[{ value: ALL, label: t("users.search.any") }, ...roles.data.map((r) => ({ value: r.name, label: r.name }))]}
                />
              ) : (
                <TextField label={t("users.search.role")} value={draft.role ?? ""} onChange={(e) => set({ role: e.target.value.trim() })} onClear={() => set({ role: "" })} />
              )}
            </div>
            <Actions>
              <Button type="submit" variant="outline">
                {t("users.search.button")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft({});
                  setSearch({});
                }}
              >
                {t("users.search.clear")}
              </Button>
            </Actions>
          </form>
          <ErrorAlert error={first.error} />
          <ErrorAlert error={decide.error} />
          <DoneAlert watch={decide.doneId}>{decide.done}</DoneAlert>
          {deleted ? <DoneAlert>{t("users.account.deleted", { email: deleted })}</DoneAlert> : null}
          {first.loading ? <Loading /> : null}
          {first.data ? (
            <DataTable
              rows={users}
              rowKey={(u) => u.id}
              columns={[
                {
                  header: t("users.col.user"),
                  cell: (u) => (
                    <div className="flex items-center gap-3">
                      <div className="flex min-w-0 flex-col">
                        <strong className="truncate">{u.email}</strong>
                        {u.name ? <span className="truncate text-xs text-muted-foreground">{u.name}</span> : null}
                      </div>
                    </div>
                  ),
                },
                { header: t("users.col.roles"), cell: (u) => <BadgeList items={u.roles} /> },
                {
                  header: t("users.col.status"),
                  cell: (u) => {
                    const s = statusOf(u);
                    return <Badge variant={s === "active" ? "success" : s === "disabled" ? "destructive" : "warning"}>{t(`users.status.${s}`)}</Badge>;
                  },
                },
                {
                  header: t("users.col.mfa"),
                  cell: (u) => (u.mfaEnforced ? t("users.mfaState.required") : u.mfaEnabled ? t("users.mfaState.enrolled") : "-"),
                },
                {
                  header: t("users.col.lastLogin"),
                  cell: (u) => formatDateTime(u.lastLoginAt, lang) ?? <span className="text-muted-foreground">{t("users.never")}</span>,
                },
                { header: t("users.col.added"), cell: (u) => formatDate(u.createdAt, lang) ?? "-" },
                {
                  header: <span className="sr-only">{t("users.manage")}</span>,
                  className: "text-right",
                  cell: (u) => (
                    <div className="flex items-center justify-end gap-2">
                      {statusOf(u) === "awaiting_approval" && can(ROUTES.approveUser) ? (
                        <SplitButton
                          testId={`quick-${u.id}`}
                          busy={decide.busy}
                          menuLabel={t("users.account.moreDecisionsFor", { email: u.email })}
                          actions={[
                            { key: "approve", label: t("users.account.approve"), icon: Check, onSelect: () => void approve(u) },
                            { key: "reject", label: t("users.account.reject"), icon: X, destructive: true, onSelect: () => void reject(u) },
                          ]}
                        />
                      ) : null}
                      <Button asChild variant="outline" size="sm" className={ROW_ACTION}>
                        <Link to={`/users/${encodeURIComponent(u.id)}`} aria-label={t("users.manageAria", { email: u.email })}>
                          <ActionLabel icon={Pencil} iconClassName={iconTone.edit}>{t("users.manage")}</ActionLabel>
                        </Link>
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          ) : null}
          <LoadMore paged={paged} />
          {dialog}
        </CardContent>
      </Card>
    </>
  );
}
