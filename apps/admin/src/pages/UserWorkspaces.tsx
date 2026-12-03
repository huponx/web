import { Can } from "@huponx/auth-client";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, useAction, useLoad } from "@huponx/ui-kit";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ROUTES } from "../authz";
import { Actions, DoneAlert, ErrorAlert, Loading, TextField } from "../components/common";
import { useMoney } from "../money";

const MIN = 1;
const MAX = 100;

function Editor({ userId, initial, reload }: { userId: string; initial: { own: number; used: number; effective: number }; reload: () => void }) {
  const { t } = useTranslation();
  const api = useMoney();
  const a = useAction();
  const [text, setText] = useState(initial.own ? String(initial.own) : "");
  // what the server holds after a save replaces the field; the notice of the save stays (no new key)
  useEffect(() => setText(initial.own ? String(initial.own) : ""), [initial.own]);
  const n = Number(text);
  const valid = Number.isInteger(n) && n >= MIN && n <= MAX;

  async function write(value: number, done: string) {
    if (await a.run(() => api.setUserLimit(userId, value).then(() => true), done)) reload();
  }
  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (valid) void write(n, t("users.workspaces.saved"));
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} data-testid="user-workspaces">
      <p className="text-sm text-muted-foreground" data-testid="workspaces-usage">
        {t("users.workspaces.usage", { used: initial.used, limit: initial.effective })} {initial.own > 0 ? t("users.workspaces.own") : t("users.workspaces.default")}
      </p>
      <Can route={ROUTES.putUserLimit}>
        <div className="flex flex-wrap items-end gap-3">
          <TextField
            label={t("users.workspaces.override")}
            type="number"
            inputMode="numeric"
            min={MIN}
            max={MAX}
            value={text}
            placeholder={t("users.workspaces.defaultPlaceholder")}
            clearable={false}
            onChange={(e) => setText(e.target.value)}
            className="w-40"
          />
          <Button type="button" variant="outline" busy={a.busy} disabled={initial.own === 0} onClick={() => void write(0, t("users.workspaces.removed"))}>
            {t("users.workspaces.useDefault")}
          </Button>
        </div>
      </Can>
      <ErrorAlert error={a.error} />
      <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
      <Can route={ROUTES.putUserLimit}>
        <Actions>
          <Button type="submit" busy={a.busy} disabled={!valid || n === initial.own}>
            {t("users.workspaces.save")}
          </Button>
        </Actions>
      </Can>
    </form>
  );
}

/** How many family workspaces a user is in against the limit in effect, and the own limit an administrator can set. */
export function UserWorkspaces({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const api = useMoney();
  const { data, error, reload } = useLoad(() => api.userLimit(userId), [api, userId]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("users.workspaces.title")}</CardTitle>
        <CardDescription>{t("users.workspaces.description")}</CardDescription>
      </CardHeader>
      <CardContent>{error ? <ErrorAlert error={error} /> : data ? <Editor key={userId} userId={userId} initial={{ own: data.limit.maxFamilies, used: data.limit.used, effective: data.effective }} reload={reload} /> : <Loading />}</CardContent>
    </Card>
  );
}
