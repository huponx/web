import type { AuthClient } from "@huponx/auth-client";
import { useAuth } from "@huponx/auth-client";
import type { HolidayCountry, HolidayDay, HolidayKind } from "@huponx/ui-kit";
import { useMemo } from "react";

// The calendar calls of the gateway (the days off of each country). protojson: camelCase, enums by name.

interface WireCountry {
  country: string;
  name?: string;
  weekendDays?: number;
}

interface WireDay {
  day: string;
  kind?: string;
  name?: string;
}

const toCountry = (c: WireCountry): HolidayCountry => ({ country: c.country, name: c.name ?? c.country, weekendDays: c.weekendDays ?? 65 });
const toDay = (d: WireDay): HolidayDay => ({ day: d.day, kind: d.kind === "DAY_KIND_WORKDAY" ? "workday" : "holiday", name: d.name ?? "" });
const kindName = (k: HolidayKind) => (k === "workday" ? "DAY_KIND_WORKDAY" : "DAY_KIND_HOLIDAY");

export function calendarApi(c: AuthClient) {
  const e = encodeURIComponent;
  const base = (country: string) => `/api/calendar/countries/${e(country)}`;
  return {
    countries: () => c.api<{ countries?: WireCountry[] }>("GET", "/api/calendar/countries").then((r) => (r.countries ?? []).map(toCountry)),
    saveCountry: (x: HolidayCountry) => c.api<unknown>("PUT", base(x.country), { name: x.name, weekendDays: x.weekendDays }),
    days: (country: string, year: number) => c.api<{ days?: WireDay[] }>("GET", `${base(country)}/days?from=${year}-01-01&to=${year}-12-31`).then((r) => (r.days ?? []).map(toDay)),
    coverage: (country: string) => c.api<{ years?: number[] }>("GET", `${base(country)}/coverage`).then((r) => r.years ?? []),
    saveDay: (country: string, d: HolidayDay) => c.api<unknown>("PUT", `${base(country)}/days/${e(d.day)}`, { kind: kindName(d.kind), name: d.name }),
    deleteDay: (country: string, day: string) => c.api<unknown>("DELETE", `${base(country)}/days/${e(day)}`),
    importDays: (country: string, days: HolidayDay[]) => c.api<{ imported?: number }>("POST", `${base(country)}/import`, { days: days.map((d) => ({ day: d.day, kind: kindName(d.kind), name: d.name })) }),
    copyYear: (country: string, fromYear: number, toYear: number) => c.api<{ copied?: number }>("POST", `${base(country)}/copy-year`, { fromYear, toYear }),
  };
}

export type CalendarApi = ReturnType<typeof calendarApi>;

export function useCalendar(): CalendarApi {
  const { client } = useAuth();
  return useMemo(() => calendarApi(client), [client]);
}
