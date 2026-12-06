import { useAuth, useMaintenance } from "@huponx/auth-client";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DateTimePicker, useAction } from "@huponx/ui-kit";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "../components/ConfirmDialog";
import { DoneAlert, ErrorAlert, PageTitle, SelectField, TextAreaField } from "../components/common";

type Mode = "off" | "announce" | "block";

/** How long a state lasts: the safety net that ends it by itself (the gateway accepts 60 s to 24 h). */
const DURATIONS = [15, 30, 60, 120, 360, 1440];

/** `datetime-local` value (local time, no zone) -> RFC 3339 in UTC; undefined when empty or not a date. */
function toRFC3339(local: string): string | undefined {
  if (!local) return undefined;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** Switch the maintenance mode of the gateway: announce it (a banner), block the web apps, or switch it off. Needs system:maintenance:write. */
export function Maintenance() {
  const { t, i18n } = useTranslation();
  const { client } = useAuth();
  const state = useMaintenance();
  const { confirm, dialog } = useConfirm();
  const a = useAction();
  const [mode, setMode] = useState<Mode>("announce");
  const [message, setMessage] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [minutes, setMinutes] = useState("60");
  // the form starts from the state that is running, once
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || state.mode === "off") return;
    seeded.current = true;
    setMode(state.mode);
    setMessage(state.message ?? "");
  }, [state]);

  const fmt = (iso: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage ?? "en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const endsAt = () => new Date(Date.now() + Number(minutes) * 60_000).toISOString();

  async function apply() {
    if (mode === "off") {
      await a.run(() => client.clearMaintenance(), t("maintenancePage.cleared"));
      return;
    }
    if (mode === "block" && !(await confirm({ title: t("maintenancePage.confirmBlock"), message: t("maintenancePage.confirmBlockMessage", { time: fmt(endsAt()) }), confirmLabel: t("maintenancePage.confirmBlockLabel") }))) return;
    const body = { mode, message: message.trim() || undefined, starts_at: mode === "announce" ? toRFC3339(startsAt) : undefined, ttl_seconds: Number(minutes) * 60 };
    await a.run(() => client.setMaintenance(body), t("maintenancePage.applied"));
  }

  const startsShown = state.starts_at && !Number.isNaN(Date.parse(state.starts_at)) ? fmt(state.starts_at) : undefined;
  const expiresShown = state.expires_at && !Number.isNaN(Date.parse(state.expires_at)) ? fmt(state.expires_at) : undefined;

  return (
    <>
      {dialog}
      <PageTitle description={t("maintenancePage.intro")}>{t("maintenancePage.title")}</PageTitle>
      <Card className="mt-4" data-testid="maintenance-state">
        <CardHeader>
          <CardTitle>{t("maintenancePage.current")}</CardTitle>
          <CardDescription data-testid="maintenance-current">{t(`maintenancePage.state.${state.mode}`)}</CardDescription>
        </CardHeader>
        {state.mode !== "off" ? (
          <CardContent className="flex flex-col gap-1 text-sm">
            {state.message ? <p>{state.message}</p> : null}
            {startsShown ? <p className="text-muted-foreground">{t("maintenancePage.startsAtShown", { time: startsShown })}</p> : null}
            {expiresShown ? <p className="text-muted-foreground">{t("maintenancePage.expiresAt", { time: expiresShown })}</p> : null}
            <div className="mt-2">
              <Button variant="outline" busy={a.busy} onClick={() => void a.run(() => client.clearMaintenance(), t("maintenancePage.cleared"))}>
                {t("maintenancePage.switchOff")}
              </Button>
            </div>
          </CardContent>
        ) : null}
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{t("maintenancePage.form")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <SelectField
            label={t("maintenancePage.mode")}
            value={mode}
            onValueChange={(v) => setMode(v as Mode)}
            options={[
              { value: "off", label: t("maintenancePage.modeOff") },
              { value: "announce", label: t("maintenancePage.modeAnnounce") },
              { value: "block", label: t("maintenancePage.modeBlock") },
            ]}
          />
          {mode !== "off" ? (
            <>
              <TextAreaField label={t("maintenancePage.message")} hint={t("maintenancePage.messageHint")} rows={3} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
              {mode === "announce" ? (
                <div className="flex flex-col gap-2">
                  <span id="maintenance-starts-label" className="text-sm font-medium">
                    {t("maintenancePage.startsAt")}
                  </span>
                  <DateTimePicker value={startsAt} onChange={setStartsAt} locale={i18n.resolvedLanguage} aria-labelledby="maintenance-starts-label" />
                  <p className="text-xs text-muted-foreground">{t("maintenancePage.startsAtHint")}</p>
                </div>
              ) : null}
              <SelectField
                label={t("maintenancePage.duration")}
                hint={`${t("maintenancePage.durationHint")} ${t("maintenancePage.willEnd", { time: fmt(endsAt()) })}`}
                value={minutes}
                onValueChange={setMinutes}
                options={DURATIONS.map((m) => ({ value: String(m), label: t(`maintenancePage.d${m}`) }))}
              />
            </>
          ) : null}
          <ErrorAlert error={a.error} />
          <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
          <div className="flex justify-end">
            <Button busy={a.busy} onClick={() => void apply()}>
              {mode === "off" ? t("maintenancePage.switchOff") : t("maintenancePage.apply")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
