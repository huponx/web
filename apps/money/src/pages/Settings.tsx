import { AutoSaveSwitchRow, Button, Card, CardContent, CardHeader, CardTitle, DoneAlert, ErrorAlert, Loading, PageTitle, SelectField, canonicalTimeZone, timeZoneOptions, useAction, useLoad } from "@huponx/ui-kit";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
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
  { key: "installments", family: false },
];

/** The Save button of a panel: the accessible name says which panel; the result of the save shows in the panel. */
function PanelSave({ act, dirty, label }: { act: ReturnType<typeof useAction>; dirty: boolean; label: string }) {
  const { t } = useTranslation();
  return (
    <>
      <ErrorAlert error={act.error} />
      <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
      <div className="flex justify-end">
        <Button type="submit" busy={act.busy} disabled={!dirty} aria-label={label}>
          {t("common.save")}
        </Button>
      </div>
    </>
  );
}

/** The own privacy, the time zone and the notifications the workspace sends. The switches store at once and show it at the switch; the time zone has its own Save. An owner or an admin changes the last two (off = never sent), the others only read. */
export function SettingsPage() {
  const { t } = useTranslation();
  const { api, manager, family, tick, hideBalances, setHideBalances, moneyKeyboard, setMoneyKeyboard } = useFinanceContext();
  const loaded = useLoad(() => api.settings(), [api, tick]);
  const zoneAct = useAction();
  const [timezone, setTimezone] = useState<string>();
  const known = useRef<string>();
  // what was read replaces the draft of the time zone only when it has no unsaved edit
  useEffect(() => {
    const d = loaded.data;
    if (!d) return;
    setTimezone((cur) => (cur !== undefined && known.current !== undefined && cur !== known.current ? cur : canonicalTimeZone(d.timezone)));
    known.current = canonicalTimeZone(d.timezone);
  }, [loaded.data]);
  if (loaded.loading && !loaded.data) return <Loading />;
  const saved = loaded.data?.notifications;
  if (!saved || !timezone) return <ErrorAlert error={loaded.error} />;

  const zoneDirty = timezone !== canonicalTimeZone(loaded.data?.timezone ?? "");
  const submit = (run: () => Promise<unknown>) => (ev: FormEvent) => {
    ev.preventDefault();
    void run();
  };
  const saveZone = submit(async () => {
    if ((await zoneAct.run(() => api.updateTimezone(timezone).then(() => true), t("settings.timezoneSaved"))) !== undefined) loaded.reload();
  });
  // a switch stores the saved state plus its own change, never the unsaved edit of another field
  const saveNotification = async (key: Kind, on: boolean) => {
    await api.updateNotifications({ ...saved, [key]: on });
    loaded.reload();
  };

  return (
    <>
      <PageTitle>{t("settings.title")}</PageTitle>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.privacy")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* a setting of the user, not of the workspace: it is saved at once, so it has no Save */}
          <AutoSaveSwitchRow label={t("settings.hideBalances")} hint={t("settings.hideBalancesHint")} checked={hideBalances} onSave={setHideBalances} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.input")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <AutoSaveSwitchRow label={t("settings.moneyKeyboard")} hint={t("settings.moneyKeyboardHint")} checked={moneyKeyboard === "text"} onSave={(on) => setMoneyKeyboard(on ? "text" : "numeric")} />
        </CardContent>
      </Card>
      <form onSubmit={saveZone}>
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.timezone")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("settings.timezoneHint")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <SelectField label={t("settings.timezone")} value={timezone} onValueChange={setTimezone} disabled={!manager} options={timeZoneOptions(timezone).map((z) => ({ value: z, label: z }))} />
            {manager ? <PanelSave act={zoneAct} dirty={zoneDirty} label={t("settings.saveTimezone")} /> : null}
          </CardContent>
        </Card>
      </form>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.notifications")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("settings.intro")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {SWITCHES.filter((s) => family || !s.family).map((s) => (
            <AutoSaveSwitchRow key={s.key} label={t(`settings.${s.key}`)} hint={t(`settings.${s.key}Hint`)} checked={saved[s.key]} disabled={!manager} onSave={(on) => saveNotification(s.key, on)} />
          ))}
          {manager ? null : <p className="text-sm text-muted-foreground">{t("settings.managerOnly")}</p>}
        </CardContent>
      </Card>
    </>
  );
}
