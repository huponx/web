import { Button, Card, CardContent, CardHeader, CardTitle, DoneAlert, ErrorAlert, Loading, PageTitle, SelectField, SwitchRow, useAction, useLoad } from "@huponx/ui-kit";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { NotificationSettings } from "../finance";

type Kind = keyof NotificationSettings;

/** What each switch is for. A personal workspace has no other member: only the first two apply to it. */
const SWITCHES: { key: Kind; family: boolean }[] = [
  { key: "budget", family: false },
  { key: "debtDue", family: false },
  { key: "accountAccess", family: true },
  { key: "memberActivity", family: true },
  { key: "plannedDue", family: false },
  { key: "savings", family: false },
];

/** The IANA time zones of the browser, the current one first when the list lacks it. */
function timeZones(current: string): string[] {
  const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return list.includes(current) ? list : [current, ...list];
}

/** The notifications the workspace sends. An owner or an admin turns each kind on or off (off = never sent); the others only read. */
export function SettingsPage() {
  const { t } = useTranslation();
  const { api, manager, family, tick } = useFinanceContext();
  const loaded = useLoad(() => api.settings(), [api, tick]);
  const act = useAction();
  const [value, setValue] = useState<NotificationSettings>();
  const [timezone, setTimezone] = useState<string>();
  useEffect(() => {
    setValue(loaded.data?.notifications);
    setTimezone(loaded.data?.timezone);
  }, [loaded.data]);
  if (loaded.loading && !value) return <Loading />;
  if (!value || !timezone) return <ErrorAlert error={loaded.error} />;

  // the switches only change the draft; nothing is stored until Save
  const saved = loaded.data?.notifications;
  const zoneChanged = timezone !== loaded.data?.timezone;
  const dirty = zoneChanged || SWITCHES.some((s) => value[s.key] !== saved?.[s.key]);
  async function save() {
    if (!value || !timezone) return;
    // only what changed is sent: the time zone and the switches are two parts of the same settings
    const r = await act.run(async () => {
      if (SWITCHES.some((s) => value[s.key] !== saved?.[s.key])) await api.updateNotifications(value);
      if (zoneChanged) await api.updateTimezone(timezone);
      return true;
    }, t("settings.saved"));
    if (r !== undefined) loaded.reload();
  }

  return (
    <>
      <PageTitle>{t("settings.title")}</PageTitle>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.timezone")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("settings.timezoneHint")}</p>
        </CardHeader>
        <CardContent>
          <SelectField label={t("settings.timezone")} value={timezone} onValueChange={setTimezone} disabled={!manager} options={timeZones(timezone).map((z) => ({ value: z, label: z }))} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.notifications")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("settings.intro")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {SWITCHES.filter((s) => family || !s.family).map((s) => (
            <SwitchRow key={s.key} label={t(`settings.${s.key}`)} hint={t(`settings.${s.key}Hint`)} checked={value[s.key]} disabled={!manager} onChange={(on) => setValue({ ...value, [s.key]: on })} />
          ))}
          {manager ? null : <p className="text-sm text-muted-foreground">{t("settings.managerOnly")}</p>}
        </CardContent>
      </Card>
      <ErrorAlert error={act.error} />
      <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
      {manager ? (
        <div className="flex justify-end">
          <Button busy={act.busy} disabled={!dirty} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </div>
      ) : null}
    </>
  );
}
