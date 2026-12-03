/** Today as YYYY-MM-DD in a time zone (an IANA name): the day of the workspace, not the day of the device. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  try {
    // the Canadian format is YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
}
