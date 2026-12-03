import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { MonthStepper } from "./month-stepper";
import { Calendar } from "./datetime/calendar";
import { parseDate } from "./datetime/date-utils";
import { Button } from "./ui/button";

/** How serious an event is, as a colour: danger red, warning orange, success green, neutral grey. */
export type EventTone = "danger" | "warning" | "success" | "neutral";

/** The texts of the calendar; the kit has no i18n, the app passes them translated (English is the default). */
export interface EventCalendarLabels {
  /** Accessible name of the switch between the two views. */
  view: string;
  monthView: string;
  agendaView: string;
  previousMonth: string;
  nextMonth: string;
  /** A month or a day with nothing in it. */
  noEvents: string;
  /** The number of events of a day, for the name of its button. */
  eventCount: (count: number) => string;
  /** Accessible name of the list of the events of the chosen day. */
  dayEvents: (date: string) => string;
}

export const defaultEventCalendarLabels: EventCalendarLabels = {
  view: "View",
  monthView: "Month",
  agendaView: "Agenda",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  noEvents: "No events",
  eventCount: (count) => (count === 1 ? "1 event" : `${count} events`),
  dayEvents: (date) => `Events of ${date}`,
};

export interface EventCalendarProps<T> {
  events: T[];
  /** The day of an event, "YYYY-MM-DD". */
  getDate: (event: T) => string;
  getTone: (event: T) => EventTone;
  /** The month shown, "YYYY-MM". */
  month: string;
  onMonthChange: (month: string) => void;
  /** The chosen day, "YYYY-MM-DD" ("" for none). */
  selectedDate: string;
  onSelectDate: (date: string) => void;
  /** The content of an event in the agenda and in the panel of the chosen day (the app decides what it shows). */
  renderEvent: (event: T) => ReactNode;
  locale?: string;
  /** 1 (Monday, default) or 0 (Sunday). */
  weekStartsOn?: 0 | 1;
  /** The view to start with. */
  defaultView?: "month" | "agenda";
  labels?: Partial<EventCalendarLabels>;
  className?: string;
}

// most severe first
const SEVERITY: EventTone[] = ["danger", "warning", "success", "neutral"];

// a day is a square of at most 4rem however wide the grid is, with the same corners selected or not (the glass theme rounds a selected button into a pill)
const DAY = "mx-auto w-full max-w-16 rounded-xl glass:rounded-xl";

const CELL: Record<EventTone, string> = {
  danger: "bg-red-500/15 text-red-800 hover:bg-red-500/25 dark:text-red-300",
  warning: "bg-orange-500/15 text-orange-800 hover:bg-orange-500/25 dark:text-orange-300",
  success: "bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/25 dark:text-emerald-300",
  neutral: "bg-slate-500/15 text-slate-700 hover:bg-slate-500/25 dark:text-slate-300",
};

/** The dot before an event row: the tone of the event, in the same colours as its day on the grid. */
const DOT: Record<EventTone, string> = {
  danger: "bg-red-600 dark:bg-red-400",
  warning: "bg-orange-600 dark:bg-orange-400",
  success: "bg-emerald-600 dark:bg-emerald-400",
  neutral: "bg-slate-500 dark:bg-slate-400",
};

/** The most severe of some tones. */
const worst = (tones: EventTone[]): EventTone => SEVERITY.find((t) => tones.includes(t)) ?? "neutral";

/**
 * Events on a month grid, or as an agenda (the days of the month in order). Each day shows how many events it has, in the colour of the most
 * severe one (danger, warning, success, neutral). The chosen day lists its events below the grid; what an event looks like is the app's.
 */
export function EventCalendar<T>({ events, getDate, getTone, month, onMonthChange, selectedDate, onSelectDate, renderEvent, locale, weekStartsOn = 1, defaultView = "month", labels: given, className }: EventCalendarProps<T>) {
  const labels = { ...defaultEventCalendarLabels, ...given };
  const [view, setView] = useState<"month" | "agenda">(defaultView);

  // by day, in the order they came
  const byDay = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const e of events) {
      const d = getDate(e);
      const list = map.get(d);
      if (list) list.push(e);
      else map.set(d, [e]);
    }
    return map;
  }, [events, getDate]);
  const toneOf = useMemo(() => {
    const map = new Map<string, EventTone>();
    for (const [d, list] of byDay) map.set(d, worst(list.map(getTone)));
    return map;
  }, [byDay, getTone]);

  const days = [...byDay.keys()].filter((d) => d.startsWith(`${month}-`)).sort();
  const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const dayText = (d: string) => {
    const date = parseDate(d);
    return date ? dayFormat.format(date) : d;
  };
  const monthText = (() => {
    const [y, m] = month.split("-").map(Number) as [number, number];
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
  })();
  const chosen = byDay.get(selectedDate) ?? [];

  const list = (items: T[]) => (
    <ul className="flex flex-col">
      {items.map((e, i) => (
        <li key={i} data-tone={getTone(e)} className="flex items-center gap-3 border-b last:border-b-0">
          <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", DOT[getTone(e)])} />
          <div className="min-w-0 flex-1">{renderEvent(e)}</div>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-3", className)}>
      <div role="group" aria-label={labels.view} className="flex gap-1 self-end">
        {(["month", "agenda"] as const).map((v) => (
          <Button key={v} type="button" size="sm" variant={view === v ? "default" : "outline"} aria-pressed={view === v} onClick={() => setView(v)}>
            {v === "month" ? labels.monthView : labels.agendaView}
          </Button>
        ))}
      </div>

      {view === "month" ? (
        <>
          <Calendar
            value={selectedDate}
            onSelect={onSelectDate}
            month={month}
            onMonthChange={onMonthChange}
            locale={locale}
            weekStartsOn={weekStartsOn}
            size="lg"
            labels={{ previousMonth: labels.previousMonth, nextMonth: labels.nextMonth }}
            dayClassName={(d) => cn(DAY, toneOf.has(d) && CELL[toneOf.get(d)!])}
            dayLabel={(d) => (byDay.has(d) ? labels.eventCount(byDay.get(d)!.length) : undefined)}
            renderDay={(d, date) => (
              <span className="flex flex-col items-center leading-tight">
                <span>{date.getDate()}</span>
                {byDay.has(d) ? (
                  <span data-testid={`count-${d}`} data-tone={toneOf.get(d)} className="text-[10px] font-semibold">
                    {byDay.get(d)!.length}
                  </span>
                ) : null}
              </span>
            )}
          />
          {selectedDate ? (
            <section aria-label={labels.dayEvents(selectedDate)} className="flex flex-col gap-2">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 border-b pb-2 text-sm font-semibold">
                {dayText(selectedDate)}
                {chosen.length > 0 ? <span className="text-xs font-normal text-muted-foreground">{labels.eventCount(chosen.length)}</span> : null}
              </h3>
              {chosen.length === 0 ? <p className="text-sm text-muted-foreground">{labels.noEvents}</p> : list(chosen)}
            </section>
          ) : null}
        </>
      ) : (
        <section aria-label={monthText} className="flex flex-col gap-4">
          {/* the same stepper as the month of every page: arrows at the sides, the month between them (it opens a picker) */}
          <MonthStepper value={month} onChange={onMonthChange} locale={locale} labels={{ previous: labels.previousMonth, next: labels.nextMonth }} className="sm:flex sm:w-full" />
          {days.length === 0 ? <p className="text-sm text-muted-foreground">{labels.noEvents}</p> : null}
          {days.map((d) => (
            <div key={d} data-testid={`agenda-${d}`} className="flex flex-col gap-2">
              <button
                type="button"
                aria-pressed={d === selectedDate}
                onClick={() => onSelectDate(d)}
                className={cn("w-fit rounded-md px-1 text-left text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50", d === selectedDate && "bg-accent")}
              >
                {dayText(d)}
              </button>
              {list(byDay.get(d)!)}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
