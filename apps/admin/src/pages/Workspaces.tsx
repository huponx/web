import { useAuth } from "@huponx/auth-client";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, TextField, UserOverrideTable, useAction, useLoad } from "@huponx/ui-kit";
import type { UserOverrideLabels } from "@huponx/ui-kit";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useIdentity } from "../api";
import { ROUTES } from "../authz";
import { DoneAlert, ErrorAlert, Loading, PageTitle } from "../components/common";
import { useMoney } from "../money";

const MIN = 1;
const MAX = 100;

/** How many family workspaces a user may be in: one limit for everybody and exceptions for single users. */
function WorkspaceLimits() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const api = useMoney();
  const identity = useIdentity();
  const limits = useLoad(() => api.limits(), [api]);
  const users = useLoad(() => api.userLimits(), [api]);
  const save = useAction();
  const [draft, setDraft] = useState("");
  const write = can(ROUTES.putWorkspaceLimits);
  useEffect(() => {
    if (limits.data) setDraft(limits.data.maxFamilies ? String(limits.data.maxFamilies) : "");
  }, [limits.data]);

  const labels = useMemo<Partial<UserOverrideLabels>>(
    () => ({
      user: t("workspaces.limits.user"),
      value: t("workspaces.limits.value"),
      used: t("workspaces.limits.used"),
      actions: t("workspaces.limits.actions"),
      empty: t("workspaces.limits.empty"),
      search: t("workspaces.limits.search"),
      searchHint: t("workspaces.limits.searchHint"),
      noResults: t("workspaces.limits.noResults"),
      add: t("workspaces.limits.add"),
      save: t("common.save"),
      remove: t("workspaces.limits.remove"),
      everybody: (v) => t("workspaces.limits.everybody", { value: v }),
      range: (min, max) => t("workspaces.limits.range", { min, max }),
      removeAria: (name) => t("workspaces.limits.removeAria", { name }),
      saveAria: (name) => t("workspaces.limits.saveAria", { name }),
      pickAria: (name) => t("workspaces.limits.pickAria", { name }),
    }),
    [t],
  );

  if (limits.loading && !limits.data) return <Loading />;
  if (!limits.data) return <ErrorAlert error={limits.error} />;
  const n = draft === "" ? 0 : Number(draft);
  const valid = Number.isInteger(n) && (n === 0 || (n >= MIN && n <= MAX));
  const dirty = n !== limits.data.maxFamilies;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("workspaces.limits.title")}</CardTitle>
          <CardDescription>{t("workspaces.limits.intro")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save.run(() => api.setLimits(n).then(() => true), t("workspaces.limits.saved")).then((r) => r && limits.reload());
            }}
          >
            <div className="w-40">
              <TextField
                label={t("workspaces.limits.global")}
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX}
                value={draft}
                disabled={!write}
                clearable={false}
                placeholder={String(limits.data.defaultMaxFamilies)}
                hint={t("workspaces.limits.globalHint", { value: limits.data.defaultMaxFamilies })}
                onChange={(e) => setDraft(e.target.value)}
              />
            </div>
            {write ? (
              <Button type="submit" busy={save.busy} disabled={!valid || !dirty}>
                {t("workspaces.limits.save")}
              </Button>
            ) : null}
          </form>
          <ErrorAlert error={save.error} />
          <DoneAlert watch={save.doneId}>{save.done}</DoneAlert>
          <p className="text-xs text-muted-foreground">{t("workspaces.limits.lowerNote")}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("workspaces.limits.perUser")}</CardTitle>
          <CardDescription>{t("workspaces.limits.perUserHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ErrorAlert error={users.error} />
          {users.data ? (
            <UserOverrideTable
              labels={labels}
              defaultValue={limits.data.effectiveMaxFamilies}
              rows={users.data.map((u) => ({ userId: u.userId, name: u.name, email: u.email, value: u.maxFamilies, used: u.used }))}
              min={MIN}
              max={MAX}
              canWrite={can(ROUTES.putUserLimit)}
              searchUsers={(q) => identity.listUsers(q).then((r) => (r.users ?? []).map((u) => ({ id: u.id, name: u.name, email: u.email })))}
              onSet={async (id, v) => {
                await api.setUserLimit(id, v);
                users.reload();
              }}
              onClear={async (id) => {
                await api.setUserLimit(id, 0);
                users.reload();
              }}
            />
          ) : (
            <Loading />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** The settings of the workspaces that an administrator owns. */
export function Workspaces() {
  const { t } = useTranslation();
  return (
    <>
      <PageTitle description={t("workspaces.intro")}>{t("workspaces.title")}</PageTitle>
      <WorkspaceLimits />
    </>
  );
}
