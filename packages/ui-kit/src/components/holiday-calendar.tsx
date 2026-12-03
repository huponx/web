import { CalendarPlus, Copy, Globe, Pencil, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { DatePicker } from "./datetime/pickers";
import { InlineMessage } from "./inline-message";
import { DataTable, SelectField, TextAreaField, TextField } from "./page-parts";
import { ResponsiveDialog } from "./responsive-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

/** A country that has a calendar. `weekendDays` is a mask of the weekly days off: bit n is the weekday n (Sunday 0 … Saturday 6). */
export interface HolidayCountry {
  country: string;
  name: string;
  weekendDays: number;
}

/** `holiday`: a day off that is not a weekly one. `workday`: a weekly day off that is worked (a make-up day). */
export type HolidayKind = "holiday" | "workday";

export interface HolidayDay {
  /** YYYY-MM-DD */
  day: string;
  kind: HolidayKind;
  name: string;
}

/** The texts of the calendar; the kit has no i18n, the app passes them translated (English is the default). */
export interface HolidayLabels {
  country: string;
  year: string;
  holiday: string;
  workday: string;
  date: string;
  /** The last day of a holiday that lasts several days (optional). */
  dateTo: string;
  dateToHint: string;
  kind: string;
  name: string;
  actions: string;
  add: string;
  edit: string;
  delete: string;
  save: string;
  cancel: string;
  empty: string;
  addDay: string;
  editDay: string;
  import: string;
  importTitle: string;
  importHint: string;
  importButton: string;
  /** A line that could not be read: the line number and the line. */
  importBadLine: (n: number, line: string) => string;
  /** The period of a holiday is wrong: the end is before the start or it is longer than the limit. */
  periodInvalid: (max: number) => string;
  importDone: (n: number) => string;
  copyYear: (from: number) => string;
  copied: (n: number) => string;
  weekend: string;
  weekendHint: string;
  addCountry: string;
  addCountryTitle: string;
  /** The placeholder of the country list of the dialog. */
  pickCountry: string;
  coverage: string;
  covered: (year: number) => string;
  missing: (year: number) => string;
  /** Accessible name of the edit/delete button of a row. */
  editAria: (day: string) => string;
  deleteAria: (day: string) => string;
}

export const defaultHolidayLabels: HolidayLabels = {
  country: "Country",
  year: "Year",
  holiday: "Holiday",
  workday: "Working day",
  date: "Date",
  dateTo: "Until (optional)",
  dateToHint: "For a holiday of several days: every day from the date to this one is entered with the same name.",
  kind: "Type",
  name: "Name",
  actions: "Actions",
  add: "Add",
  edit: "Edit",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  empty: "No days entered for this year.",
  addDay: "Add a day",
  editDay: "Edit the day",
  import: "Import",
  importTitle: "Import days",
  importHint: "One day or period per line: YYYY-MM-DD,name or YYYY-MM-DD..YYYY-MM-DD,name for several days (2027-02-05..2027-02-13,Lunar New Year). Add ,workday after the date for a make-up working day (2026-05-09,workday,Make-up).",
  importButton: "Import",
  importBadLine: (n, line) => `Line ${n} cannot be read: ${line}`,
  periodInvalid: (max) => `The end date must not be before the start, and the period is at most ${max} days.`,
  importDone: (n) => `${n} days imported`,
  copyYear: (from) => `Copy from ${from}`,
  copied: (n) => `${n} days copied`,
  weekend: "Weekly days off",
  weekendHint: "The days of the week that are not working days in this country.",
  addCountry: "Add a country",
  addCountryTitle: "Add a country",
  pickCountry: "Choose a country",
  coverage: "Years entered",
  covered: (year) => `${year} is entered`,
  missing: (year) => `${year} has no days yet`,
  editAria: (day) => `Edit ${day}`,
  deleteAria: (day) => `Delete ${day}`,
};

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const; // Monday first

/** The longest holiday in one entry: a typo in a year must not enter a year of days off. */
export const MAX_PERIOD_DAYS = 31;

const validDate = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

/** Every date from `from` to `to`, both included; undefined when a date is not valid, `to` is before `from` or the period is too long. */
export function expandPeriod(from: string, to: string): string[] | undefined {
  if (!validDate(from) || !validDate(to) || to < from) return undefined;
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
    if (out.length > MAX_PERIOD_DAYS) return undefined;
  }
  return out;
}

/** Parses the lines of an import. A line is `YYYY-MM-DD,name` or `YYYY-MM-DD,workday,name`; blank lines are skipped. */
export function parseHolidayLines(text: string): { days: HolidayDay[]; bad: { n: number; line: string }[] } {
  const days: HolidayDay[] = [];
  const bad: { n: number; line: string }[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    // a day, or a period of days: 2027-02-05..2027-02-13
    const [from = "", to = from] = (parts[0] ?? "").split("..").map((p) => p.trim());
    const dates = expandPeriod(from, to);
    if (!dates) {
      bad.push({ n: i + 1, line });
      return;
    }
    const workday = parts[1]?.toLowerCase() === "workday";
    const name = (workday ? parts.slice(2) : parts.slice(1)).join(", ");
    for (const day of dates) days.push({ day, kind: workday ? "workday" : "holiday", name });
  });
  return { days, bad };
}

export interface ImportDaysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: HolidayLabels;
  /** Gets the parsed days; a rejected promise keeps the dialog open and shows the error. */
  onImport: (days: HolidayDay[]) => Promise<void> | void;
}

/** A text area for a whole year of days, checked line by line before it is sent. */
export function ImportDaysDialog({ open, onOpenChange, labels, onImport }: ImportDaysDialogProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const { days, bad } = parseHolidayLines(text);
    if (bad.length) {
      setError(labels.importBadLine(bad[0]!.n, bad[0]!.line));
      return;
    }
    if (!days.length) return;
    setBusy(true);
    try {
      await onImport(days);
      setError(undefined);
      setText("");
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={labels.importTitle}>
      <TextAreaField label={labels.importTitle} hint={labels.importHint} rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      {error ? (
        <InlineMessage tone="error" size="sm" data-testid="import-error">
          {error}
        </InlineMessage>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          {labels.cancel}
        </Button>
        <Button busy={busy} disabled={!text.trim()} onClick={() => void submit()}>
          {labels.importButton}
        </Button>
      </div>
    </ResponsiveDialog>
  );
}

export interface AddCountryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  labels: HolidayLabels;
  locale?: string;
  /** The countries that have no calendar yet. */
  available: { code: string; name: string }[];
  /** Gets the country; a rejected promise keeps the dialog open and shows the error. */
  onAdd: (c: HolidayCountry) => Promise<void> | void;
}

/** Picks a country that has no calendar yet and its weekly days off (Saturday and Sunday to start with). */
export function AddCountryDialog({ open, onOpenChange, labels, locale, available, onAdd }: AddCountryDialogProps) {
  const [code, setCode] = useState("");
  const [mask, setMask] = useState(65);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const wd = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }), [locale]);
  const picked = available.find((c) => c.code === code);

  async function submit() {
    if (!picked) return;
    setBusy(true);
    try {
      await onAdd({ country: picked.code, name: picked.name, weekendDays: mask });
      setError(undefined);
      setCode("");
      setMask(65);
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={labels.addCountryTitle}>
      <SelectField label={labels.country} value={code} onValueChange={setCode} options={[{ value: "", label: labels.pickCountry }, ...available.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` }))]} />
      <fieldset className="flex flex-col gap-2" data-testid="add-country-weekend">
        <legend className="text-sm font-medium">{labels.weekend}</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((n) => {
            const on = (mask & (1 << n)) !== 0;
            return (
              <Button
                key={n}
                type="button"
                size="sm"
                variant={on ? "default" : "outline"}
                aria-pressed={on}
                className="min-w-12"
                onClick={() => setMask((m) => ((m ^ (1 << n)) < 1 ? m : m ^ (1 << n)))} // at least one day off a week
              >
                {wd.format(new Date(Date.UTC(2023, 0, 1 + n)))}
              </Button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{labels.weekendHint}</p>
      </fieldset>
      {error ? (
        <InlineMessage tone="error" size="sm" data-testid="add-country-error">
          {error}
        </InlineMessage>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          {labels.cancel}
        </Button>
        <Button busy={busy} disabled={!picked} onClick={() => void submit()}>
          {labels.save}
        </Button>
      </div>
    </ResponsiveDialog>
  );
}

export interface HolidayTableProps {
  days: HolidayDay[];
  labels: HolidayLabels;
  locale?: string;
  canWrite: boolean;
  onEdit: (d: HolidayDay) => void;
  onDelete: (d: HolidayDay) => void;
}

/** The days of one year, in date order. */
export function HolidayTable({ days, labels, locale, canWrite, onEdit, onDelete }: HolidayTableProps) {
  const fmt = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), [locale]);
  if (!days.length)
    return (
      <p className="text-sm text-muted-foreground" data-testid="holiday-empty">
        {labels.empty}
      </p>
    );
  return (
    <DataTable<HolidayDay>
      rows={days}
      rowKey={(d) => d.day}
      columns={[
        { header: labels.date, cell: (d) => <span className="whitespace-nowrap">{fmt.format(new Date(`${d.day}T00:00:00Z`))}</span> },
        { header: labels.name, cell: (d) => d.name || "—" },
        { header: labels.kind, cell: (d) => <Badge variant={d.kind === "workday" ? "warning" : "secondary"}>{d.kind === "workday" ? labels.workday : labels.holiday}</Badge> },
        ...(canWrite
          ? [
              {
                header: <span className="sr-only">{labels.actions}</span>,
                className: "text-right",
                cell: (d: HolidayDay) => (
                  <span className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => onEdit(d)} aria-label={labels.editAria(d.day)}>
                      <Pencil aria-hidden="true" />
                      <span className="max-sm:sr-only">{labels.edit}</span>
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => onDelete(d)} aria-label={labels.deleteAria(d.day)}>
                      <Trash2 aria-hidden="true" />
                      <span className="max-sm:sr-only">{labels.delete}</span>
                    </Button>
                  </span>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

export interface HolidayCalendarProps {
  labels?: Partial<HolidayLabels>;
  /** Language of the weekday and date names. */
  locale?: string;
  countries: HolidayCountry[];
  country: string;
  onCountryChange: (country: string) => void;
  year: number;
  onYearChange: (year: number) => void;
  /** The days of the selected country and year. */
  days: HolidayDay[];
  /** The years that have at least one day. */
  coverage: number[];
  /** May add, change and delete days (import and copy a year too). */
  canWrite: boolean;
  /** May change the weekly days off of the country. */
  canWriteCountry?: boolean;
  /** Each callback may reject: the error is shown under the toolbar. */
  onSaveDay: (d: HolidayDay) => Promise<void> | void;
  onDeleteDay: (day: string) => Promise<void> | void;
  onImport: (days: HolidayDay[]) => Promise<void> | void;
  /** Copies the days of `fromYear` into the selected year (the days already there are kept). */
  onCopyYear: (fromYear: number) => Promise<void> | void;
  onSaveCountry?: (c: HolidayCountry) => Promise<void> | void;
  /** The countries that have no calendar yet; with `onAddCountry` and `canWriteCountry` they give the "Add a country" button. */
  availableCountries?: { code: string; name: string }[];
  onAddCountry?: (c: HolidayCountry) => Promise<void> | void;
  /** Text that confirms the last action (the app's toast); rendered as is. */
  notice?: ReactNode;
}

/**
 * The days off of a country: pick a country and a year, see and edit its holidays and make-up working days, import a
 * year from text, copy the year before as a starting point, set the weekly days off. It knows no API: the app passes the
 * data and the callbacks.
 */
export function HolidayCalendar(props: HolidayCalendarProps) {
  const l = { ...defaultHolidayLabels, ...props.labels };
  const { countries, country, year, days, coverage, canWrite, canWriteCountry } = props;
  const [editing, setEditing] = useState<HolidayDay & { isNew: boolean; to?: string }>();
  const [importing, setImporting] = useState(false);
  const [addingCountry, setAddingCountry] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const current = countries.find((c) => c.country === country);
  const wd = useMemo(() => new Intl.DateTimeFormat(props.locale, { weekday: "short", timeZone: "UTC" }), [props.locale]);
  // 2023-01-01 is a Sunday: the weekday n is the 1st + n
  const weekdayName = (n: number) => wd.format(new Date(Date.UTC(2023, 0, 1 + n)));
  const years = [year - 1, year, year + 1, year + 2];
  const previous = coverage.filter((y) => y < year).pop();

  async function run(fn: () => Promise<void> | void): Promise<boolean> {
    setBusy(true);
    try {
      await fn();
      setError(undefined);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveEditing() {
    if (!editing || !/^\d{4}-\d{2}-\d{2}$/.test(editing.day)) return;
    const { isNew: _isNew, to, ...d } = editing;
    const item = { ...d, name: d.name.trim() };
    // a holiday of several days is entered as the list of its days
    const dates = to && to !== d.day ? expandPeriod(d.day, to) : undefined;
    if (to && to !== d.day && !dates) {
      setError(l.periodInvalid(MAX_PERIOD_DAYS));
      return;
    }
    if (await run(() => (dates ? props.onImport(dates.map((day) => ({ ...item, day }))) : props.onSaveDay(item)))) setEditing(undefined);
  }

  function toggleWeekday(n: number) {
    if (!current || !props.onSaveCountry) return;
    const mask = current.weekendDays ^ (1 << n);
    if (mask < 1) return; // at least one day off a week
    void run(() => props.onSaveCountry!({ ...current, weekendDays: mask }));
  }

  return (
    <div className="flex flex-col gap-4" data-testid="holiday-calendar">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-64">
          <SelectField label={l.country} value={country} onValueChange={props.onCountryChange} options={countries.map((c) => ({ value: c.country, label: `${c.name} (${c.country})` }))} />
        </div>
        <div className="w-28">
          <TextField
            label={l.year}
            type="number"
            inputMode="numeric"
            value={String(year)}
            clearable={false}
            onChange={(e) => {
              const y = Number(e.target.value);
              if (y >= 2000 && y <= 2100) props.onYearChange(y);
            }}
          />
        </div>
        {canWriteCountry && props.onAddCountry ? (
          <Button variant="outline" onClick={() => setAddingCountry(true)}>
            <Globe aria-hidden="true" />
            {l.addCountry}
          </Button>
        ) : null}
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setEditing({ day: `${year}-01-01`, kind: "holiday", name: "", isNew: true })}>
              <CalendarPlus aria-hidden="true" />
              {l.add}
            </Button>
            <Button variant="outline" onClick={() => setImporting(true)}>
              <Upload aria-hidden="true" />
              {l.import}
            </Button>
            {previous !== undefined ? (
              <Button variant="outline" busy={busy} onClick={() => void run(() => props.onCopyYear(previous))}>
                <Copy aria-hidden="true" />
                {l.copyYear(previous)}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="holiday-coverage" aria-label={l.coverage}>
        <span className="text-muted-foreground">{l.coverage}:</span>
        {years.map((y) => (
          <Badge key={y} variant={coverage.includes(y) ? "success" : "warning"} title={coverage.includes(y) ? l.covered(y) : l.missing(y)}>
            {y}
          </Badge>
        ))}
      </div>
      {!coverage.includes(year) ? (
        <InlineMessage size="sm" className="text-warning-ink" data-testid="holiday-missing">
          {l.missing(year)}
        </InlineMessage>
      ) : null}

      {current ? (
        <fieldset className="flex flex-col gap-2" data-testid="holiday-weekend">
          <legend className="text-sm font-medium">{l.weekend}</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((n) => {
              const on = (current.weekendDays & (1 << n)) !== 0;
              return (
                <Button key={n} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} disabled={!canWriteCountry || busy} className={cn("min-w-12")} onClick={() => toggleWeekday(n)}>
                  {weekdayName(n)}
                </Button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{l.weekendHint}</p>
        </fieldset>
      ) : null}

      {error ? (
        <InlineMessage tone="error" size="sm" data-testid="holiday-error">
          {error}
        </InlineMessage>
      ) : null}
      {props.notice}

      <HolidayTable days={days} labels={l} locale={props.locale} canWrite={canWrite} onEdit={(d) => setEditing({ ...d, isNew: false })} onDelete={(d) => void run(() => props.onDeleteDay(d.day))} />

      <ResponsiveDialog open={editing !== undefined} onOpenChange={(o) => !o && setEditing(undefined)} title={editing?.isNew ? l.addDay : l.editDay}>
        {editing ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{l.date}</span>
              <DatePicker value={editing.day} onChange={(v) => v && setEditing({ ...editing, day: v })} locale={props.locale} clearable={false} disabled={!editing.isNew} aria-label={l.date} />
            </div>
            {editing.isNew ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">{l.dateTo}</span>
                <DatePicker value={editing.to ?? ""} onChange={(v) => setEditing({ ...editing, to: v })} min={editing.day} locale={props.locale} aria-label={l.dateTo} />
                <p className="text-xs text-muted-foreground">{l.dateToHint}</p>
              </div>
            ) : null}
            <SelectField
              label={l.kind}
              value={editing.kind}
              onValueChange={(v) => setEditing({ ...editing, kind: v as HolidayKind })}
              options={[
                { value: "holiday", label: l.holiday },
                { value: "workday", label: l.workday },
              ]}
            />
            <TextField label={l.name} value={editing.name} maxLength={200} clearable={false} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(undefined)}>
                {l.cancel}
              </Button>
              <Button busy={busy} onClick={() => void saveEditing()}>
                {l.save}
              </Button>
            </div>
          </>
        ) : null}
      </ResponsiveDialog>

      {props.onAddCountry ? <AddCountryDialog open={addingCountry} onOpenChange={setAddingCountry} labels={l} locale={props.locale} available={props.availableCountries ?? []} onAdd={props.onAddCountry} /> : null}
      <ImportDaysDialog open={importing} onOpenChange={setImporting} labels={l} onImport={props.onImport} />
    </div>
  );
}
