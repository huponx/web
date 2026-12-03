import { AutoSaveSwitchRow, Button, Card, CardContent, CardHeader, CardTitle, canonicalTimeZone, DoneAlert, ErrorAlert, Loading, PageTitle, SelectField, timeZoneOptions, useAction, useLoad } from "@huponx/ui-kit";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { NotificationSettings } from "../billApi";
import { useBill } from "../context";

/** The switches of the notifications, in the order they show. */
const SWITCHES: (keyof NotificationSettings)[] = ["due", "assignment", "review"];

/** The time zone that decides what "today" is for due dates and overdue bills, and the notifications the workspace sends (off = never sent). The switches store at once and show it at the switch; only an owner or an admin changes them. */
export function SettingsPage() {
  const { t } = useTranslation();
  const { api, canWrite, manager, tick, reload } = useBill();
  const loaded = useLoad(() => api.settings(), [api, tick]);
  const act = useAction();
  const [timezone, setTimezone] = useState<string>();
  const known = useRef<string>();
  // what was read replaces the draft only when it has no unsaved edit
  useEffect(() => {
    const d = loaded.data;
    if (!d) return;
    setTimezone((cur) => (cur !== undefined && known.current !== undefined && cur !== known.current ? cur : canonicalTimeZone(d.timezone)));
    known.current = canonicalTimeZone(d.timezone);
  }, [loaded.data]);
  if (loaded.loading && !loaded.data) return <Loading />;
  if (!loaded.data || !timezone) return <ErrorAlert error={loaded.error} />;
  const dirty = timezone !== canonicalTimeZone(loaded.data.timezone);
  async function save(e: FormEvent) {
    e.preventDefault();
    if ((await act.run(() => api.updateSettings({ timezone }).then(() => true), t("settings.saved"))) !== undefined) {
      loaded.reload();
      reload();
    }
  }
  // a switch stores the saved state plus its own change, never the unsaved edit of the time zone
  const saveNotification = async (key: keyof NotificationSettings, on: boolean) => {
    await api.updateSettings({ notifications: { ...loaded.data!.notifications, [key]: on } });
    loaded.reload();
  };
  return (
    <>
      <PageTitle>{t("nav.settings")}</PageTitle>
      <form onSubmit={(e) => void save(e)}>
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.timezone")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("settings.timezoneHint")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <SelectField label={t("settings.timezone")} value={timezone} onValueChange={setTimezone} disabled={!canWrite} options={timeZoneOptions(timezone).map((z) => ({ value: z, label: z }))} />
            {canWrite ? (
              <>
                <ErrorAlert error={act.error} />
                <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
                <div className="flex justify-end">
                  <Button type="submit" busy={act.busy} disabled={!dirty}>
                    {t("common.save")}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("settings.managerOnly")}</p>
            )}
          </CardContent>
        </Card>
      </form>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.notifications")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("settings.notificationsHint")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {SWITCHES.map((k) => (
            <AutoSaveSwitchRow key={k} label={t(`settings.${k}`)} hint={t(`settings.${k}Hint`)} checked={loaded.data!.notifications[k]} disabled={!manager} onSave={(on) => saveNotification(k, on)} />
          ))}
          {manager ? null : <p className="text-sm text-muted-foreground">{t("settings.notificationsManagerOnly")}</p>}
        </CardContent>
      </Card>
    </>
  );
}
