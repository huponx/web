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

/** The countries to offer when the calendar service cannot be asked; the names come from the browser in the language of the app. */
const COUNTRY_CODES = ["AU", "BE", "BR", "CA", "CH", "CN", "DE", "DK", "ES", "FI", "FR", "GB", "HK", "ID", "IE", "IN", "IT", "JP", "KH", "KR", "LA", "MM", "MY", "NL", "NO", "NZ", "PH", "PT", "SA", "SE", "SG", "TH", "TW", "US", "VN"];

/** `offered` are the countries that have a calendar; the current one stays in the list even if it has none. */
function countryOptions(current: string, language: string | undefined, offered: readonly string[]) {
  const names = new Intl.DisplayNames(language, { type: "region" });
  const base = offered.length ? offered : COUNTRY_CODES;
  const codes = base.includes(current) || current === "" ? base : [...base, current];
  const list = codes.map((c) => ({ value: c, label: `${names.of(c) ?? c} (${c})` })).sort((a, b) => a.label.localeCompare(b.label, language));
  return current === "" ? [{ value: "", label: "—" }, ...list] : list;
}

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
  const { t, i18n } = useTranslation();
  const { api, manager, family, tick, hideBalances, setHideBalances, moneyKeyboard, setMoneyKeyboard } = useFinanceContext();
  const loaded = useLoad(() => api.settings(), [api, tick]);
  // the countries the admin added show up here; when the call fails the fixed list is used
  const calendar = useLoad(() => api.calendarCountries().catch(() => [] as string[]), [api]);
  const zoneAct = useAction();
  const countryAct = useAction();
  const [country, setCountry] = useState<string>();
  const [timezone, setTimezone] = useState<string>();
  const known = useRef<string>();
  // what was read replaces the draft of the time zone only when it has no unsaved edit
  useEffect(() => {
    const d = loaded.data;
    if (!d) return;
    setTimezone((cur) => (cur !== undefined && known.current !== undefined && cur !== known.current ? cur : canonicalTimeZone(d.timezone)));
    known.current = canonicalTimeZone(d.timezone);
    setCountry((cur) => cur ?? d.country);
  }, [loaded.data]);
  if (loaded.loading && !loaded.data) return <Loading />;
  const saved = loaded.data?.notifications;
  if (!saved || !timezone || country === undefined) return <ErrorAlert error={loaded.error} />;

  const zoneDirty = timezone !== canonicalTimeZone(loaded.data?.timezone ?? "");
  const submit = (run: () => Promise<unknown>) => (ev: FormEvent) => {
    ev.preventDefault();
    void run();
  };
  const saveZone = submit(async () => {
    if ((await zoneAct.run(() => api.updateTimezone(timezone).then(() => true), t("settings.timezoneSaved"))) !== undefined) loaded.reload();
  });
  const countryDirty = country !== (loaded.data?.country ?? "");
  const saveCountry = submit(async () => {
    if ((await countryAct.run(() => api.updateCountry(country).then(() => true), t("settings.countrySaved"))) !== undefined) loaded.reload();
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
      <form onSubmit={saveCountry}>
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.country")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("settings.countryHint")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <SelectField label={t("settings.country")} value={country} onValueChange={setCountry} disabled={!manager} options={countryOptions(country, i18n.resolvedLanguage, calendar.data ?? [])} />
            {manager ? <PanelSave act={countryAct} dirty={countryDirty} label={t("settings.saveCountry")} /> : null}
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
