/** Rows in runs of the same day (the list is already in date order, so a run is a day); `dayOf` reads the `YYYY-MM-DD` of a row. */
export function dayGroups<T>(items: T[], dayOf: (item: T) => string): { date: string; items: T[] }[] {
  const groups: { date: string; items: T[] }[] = [];
  for (const item of items) {
    const date = dayOf(item);
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.items.push(item);
    else groups.push({ date, items: [item] });
  }
  return groups;
}

const DAY = 86_400_000;
const utc = (d: string) => {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, day);
};

/** How far a day is from today, in days (negative: before). Both are `YYYY-MM-DD`, compared as calendar days so no time zone moves them. */
export const daysFrom = (today: string, date: string): number => Math.round((utc(date) - utc(today)) / DAY);

/** The name of a day: "today", "tomorrow", "yesterday" by the words of the caller, else the weekday and date (with the year when it is not this year). */
export function dayName(date: string, today: string, lang: string, words: { today: string; tomorrow: string; yesterday: string }): string {
  const diff = daysFrom(today, date);
  if (diff === 0) return words.today;
  if (diff === 1) return words.tomorrow;
  if (diff === -1) return words.yesterday;
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), timeZone: "UTC" }).format(new Date(utc(date)));
}
