import type { IntegrationRecord } from "@huponx/integration-client";
import { addDays, parseReading, shiftMonth, summarize } from "./evn";

const rec = (periodStart: string, quantity: number | string, meterId = "m1", extra: Record<string, unknown> = {}): IntegrationRecord =>
  ({ id: "", dataset: "daily", kind: "usage", externalKey: `${meterId}${periodStart}`, payloadJson: JSON.stringify({ meterId, granularity: "day", periodStart, quantity, ...extra }) }) as IntegrationRecord;

describe("evn dates", () => {
  it("moves days and months across the end of a month and a year", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
});

describe("parseReading", () => {
  it("reads a day record and refuses the rest", () => {
    expect(parseReading(rec("2026-12-02", "12.5"))).toEqual({ meterId: "m1", date: "2026-12-02", kwh: 12.5 });
    expect(parseReading(rec("2026-12-02", -1))).toBeUndefined();
    expect(parseReading(rec("2026-12-02", 3, "m1", { granularity: "month" }))).toBeUndefined();
    expect(parseReading(rec("12/02/2026", 3))).toBeUndefined();
    expect(parseReading({ ...rec("2026-12-02", 3), kind: "invoice" })).toBeUndefined();
    expect(parseReading({ ...rec("2026-12-02", 3), payloadJson: "{" })).toBeUndefined();
  });
});

describe("summarize", () => {
  const today = "2026-12-03";
  it("adds the meters, and takes last month up to the day of the last reading", () => {
    const s = summarize([rec("2026-11-01", 10), rec("2026-11-02", 10), rec("2026-11-03", 10), rec("2026-11-04", 99), rec("2026-12-01", 5), rec("2026-12-02", 6), rec("2026-12-02", 4, "m2")], today);
    // EVN is a day late: no reading of today, the last one is the 2nd, so last month is counted up to the 2nd
    expect(s).toEqual({ today: undefined, yesterday: 10, month: 15, lastMonthSame: 20, lastReading: "2026-12-02" });
  });
  it("replaces a record of the same meter and day by the later one", () => {
    expect(summarize([rec("2026-12-03", 5), rec("2026-12-03", 7)], today).today).toBe(7);
  });
  it("has nothing for a month without reading", () => {
    expect(summarize([rec("2026-11-20", 5)], today)).toEqual({ today: undefined, yesterday: undefined, month: undefined, lastMonthSame: undefined, lastReading: undefined });
  });
});
