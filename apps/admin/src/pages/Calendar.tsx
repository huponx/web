import { useAuth } from "@huponx/auth-client";
import { Card, CardContent, HolidayCalendar, useLoad } from "@huponx/ui-kit";
import type { HolidayLabels } from "@huponx/ui-kit";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ROUTES } from "../authz";
import { useCalendar } from "../calendar";
import { ErrorAlert, Loading, PageTitle } from "../components/common";
import { ISO_COUNTRY_CODES } from "../lib/countries";

/** The days off of each country (holidays and make-up working days), shared by the apps that move a date to a working day. */
export function Calendar() {
  const { t, i18n } = useTranslation();
  const api = useCalendar();
  const { can } = useAuth();
  const [country, setCountry] = useState("VN");
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [notice, setNotice] = useState<string>();
  const countries = useLoad(() => api.countries(), [api]);
  const days = useLoad(() => api.days(country, year), [api, country, year]);
  const coverage = useLoad(() => api.coverage(country), [api, country]);

  const labels = useMemo<Partial<HolidayLabels>>(
    () => ({
      country: t("calendar.country"),
      year: t("calendar.year"),
      holiday: t("calendar.holiday"),
      workday: t("calendar.workday"),
      date: t("calendar.date"),
      dateTo: t("calendar.dateTo"),
      dateToHint: t("calendar.dateToHint"),
      periodInvalid: () => t("calendar.periodInvalid"),
      kind: t("calendar.kind"),
      name: t("calendar.name"),
      actions: t("calendar.actions"),
      add: t("calendar.add"),
      edit: t("calendar.edit"),
      delete: t("common.delete"),
      save: t("common.save"),
      cancel: t("common.cancel"),
      empty: t("calendar.empty"),
      addDay: t("calendar.addDay"),
      editDay: t("calendar.editDay"),
      import: t("calendar.import"),
      importTitle: t("calendar.importTitle"),
      importHint: t("calendar.importHint"),
      importButton: t("calendar.import"),
      importBadLine: (n, line) => t("calendar.importBadLine", { n, line }),
      copyYear: (from) => t("calendar.copyYear", { year: from }),
      weekend: t("calendar.weekend"),
      weekendHint: t("calendar.weekendHint"),
      coverage: t("calendar.coverage"),
      addCountry: t("calendar.addCountry"),
      addCountryTitle: t("calendar.addCountry"),
      pickCountry: t("calendar.pickCountry"),
      covered: (y) => t("calendar.covered", { year: y }),
      missing: (y) => t("calendar.missing", { year: y }),
      editAria: (d) => t("calendar.editAria", { day: d }),
      deleteAria: (d) => t("calendar.deleteAria", { day: d }),
      entryMode: t("calendar.entryMode"),
      modeList: t("calendar.modeList"),
      modeCalendar: t("calendar.modeCalendar"),
      pickHint: t("calendar.pickHint"),
      selectedCount: (n) => t("calendar.selectedCount", { count: n }),
      clearSelection: t("calendar.clearSelection"),
      previousMonth: t("calendar.previousMonth"),
      nextMonth: t("calendar.nextMonth"),
      saveSelected: (n) => t("calendar.saveSelected", { count: n }),
      deleteSelected: (n) => t("calendar.deleteSelected", { count: n }),
    }),
    [t],
  );

  // the countries that have no calendar yet, named in the language of the app
  const available = useMemo(() => {
    const have = new Set((countries.data ?? []).map((c) => c.country));
    const names = new Intl.DisplayNames(i18n.resolvedLanguage, { type: "region" });
    return ISO_COUNTRY_CODES.filter((c) => !have.has(c))
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, i18n.resolvedLanguage));
  }, [countries.data, i18n.resolvedLanguage]);

  function reload() {
    days.reload();
    coverage.reload();
  }

  return (
    <>
      <PageTitle description={t("calendar.intro")}>{t("calendar.title")}</PageTitle>
      <Card className="mt-4">
        <CardContent className="flex flex-col gap-4">
          <ErrorAlert error={countries.error ?? days.error ?? coverage.error} />
          {countries.loading ? <Loading /> : null}
          {countries.data ? (
            <HolidayCalendar
              labels={labels}
              locale={i18n.resolvedLanguage}
              countries={countries.data}
              country={country}
              onCountryChange={setCountry}
              year={year}
              onYearChange={setYear}
              days={days.data ?? []}
              coverage={coverage.data ?? []}
              canWrite={can(ROUTES.putCalendarDay)}
              canWriteCountry={can(ROUTES.putCalendarCountry)}
              notice={
                notice ? (
                  <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400" data-testid="calendar-notice">
                    {notice}
                  </p>
                ) : null
              }
              onSaveDay={async (d) => {
                await api.saveDay(country, d);
                setNotice(undefined);
                reload();
              }}
              onDeleteDay={async (d) => {
                await api.deleteDay(country, d);
                setNotice(undefined);
                reload();
              }}
              onImport={async (list) => {
                const r = await api.importDays(country, list);
                setNotice(t("calendar.imported", { count: r.imported ?? list.length }));
                reload();
              }}
              onCopyYear={async (from) => {
                const r = await api.copyYear(country, from, year);
                setNotice(t("calendar.copied", { count: r.copied ?? 0 }));
                reload();
              }}
              availableCountries={available}
              onAddCountry={async (c) => {
                await api.saveCountry(c);
                setNotice(undefined);
                countries.reload();
                setCountry(c.country);
              }}
              onSaveCountry={async (c) => {
                await api.saveCountry(c);
                setNotice(undefined);
                countries.reload();
              }}
            />
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
