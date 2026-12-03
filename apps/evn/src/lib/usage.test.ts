import type { IntegrationRecord } from "@huponx/integration-client";
import { monthAverage, daily, gaps, metersOf, monthly, monthTotals, monthUsageOf, nextAlert, parseInvoice, parseMonthUsage, parseUsage, project, projectedAlerts, sumRange, usageOf, yearComparison } from "./usage";
import type { Day } from "./usage";

const rec = (kind: string, payload: unknown, over: Partial<IntegrationRecord> = {}): IntegrationRecord => ({
  id: "r",
  connectionId: "c1",
  dataset: "d",
  kind,
  externalKey: "k",
  payloadJson: typeof payload === "string" ? payload : JSON.stringify(payload),
  ...over,
});
const usage = (date: string, quantity: unknown, over: Record<string, unknown> = {}) => rec("usage", { meterId: "m1", granularity: "day", periodStart: date, quantity, unit: "kWh", ...over });
const days = (list: [string, number][]): Day[] => list.map(([date, kwh]) => ({ date, kwh }));

describe("parseUsage", () => {
  it("reads a day record", () => {
    expect(parseUsage(usage("2026-12-01", 7.5, { average: 6, costMinor: 15000 }))).toEqual({ meterId: "m1", date: "2026-12-01", kwh: 7.5, average: 6, costMinor: 15000 });
  });
  it("accepts a quantity sent as text", () => {
    expect(parseUsage(usage("2026-12-01", "7.5"))?.kwh).toBe(7.5);
  });
  it("ignores other kinds, granularities and broken payloads", () => {
    expect(parseUsage(rec("invoice", {}))).toBeUndefined();
    expect(parseUsage(usage("2026-12-01", 1, { granularity: "month" }))).toBeUndefined();
    expect(parseUsage(usage("12/01/2026", 1))).toBeUndefined();
    expect(parseUsage(usage("2026-12-01", "abc"))).toBeUndefined();
    expect(parseUsage(usage("2026-12-01", -3))).toBeUndefined();
    expect(parseUsage(rec("usage", "{oops"))).toBeUndefined();
    expect(parseUsage(rec("usage", "[]"))).toBeUndefined();
  });
});

describe("parseInvoice", () => {
  it("reads an invoice", () => {
    expect(parseInvoice(rec("invoice", { amountMinor: 450000, period: "2026-11", paid: true }))).toEqual({ period: "2026-11", amountMinor: 450000, paid: true });
    expect(parseInvoice(rec("invoice", { amountMinor: 1, period: "2026-11" }))?.paid).toBe(false);
  });
  it("ignores what is not one", () => {
    expect(parseInvoice(rec("invoice", { amountMinor: 1, period: "Nov" }))).toBeUndefined();
    expect(parseInvoice(rec("usage", { amountMinor: 1, period: "2026-11" }))).toBeUndefined();
  });
});

describe("daily", () => {
  const u = usageOf([usage("2026-12-02", 5), usage("2026-12-01", 4, { average: 4 }), usage("2026-12-01", 3, { meterId: "m2", average: 2 }), usage("2026-12-02", 9, { meterId: "m1" })]);
  it("lists the meters and keeps the last record of a day", () => {
    expect(metersOf(u)).toEqual(["m1", "m2"]);
    expect(u).toHaveLength(3);
  });
  it("adds all the meters, oldest day first", () => {
    expect(daily(u)).toEqual([
      { date: "2026-12-01", kwh: 7, average: 6, costMinor: undefined },
      { date: "2026-12-02", kwh: 9, average: undefined, costMinor: undefined },
    ]);
  });
  it("takes one meter", () => {
    expect(daily(u, "m2").map((d) => d.kwh)).toEqual([3]);
  });
});

describe("totals", () => {
  const d = days([
    ["2026-11-29", 5],
    ["2026-11-30", 6],
    ["2026-12-01", 7],
    ["2026-12-02", 8],
  ]);
  it("sums a range, both ends included", () => {
    expect(sumRange(d, "2026-11-30", "2026-12-01")).toBe(13);
    expect(sumRange(d, "2027-01-01", "2027-01-31")).toBe(0);
  });
  it("totals months and counts their readings", () => {
    expect(monthTotals(d, ["2026-10", "2026-11", "2026-12"])).toEqual([
      { month: "2026-10", kwh: 0, readings: 0 },
      { month: "2026-11", kwh: 11, readings: 2 },
      { month: "2026-12", kwh: 15, readings: 2 },
    ]);
  });
});

describe("gaps", () => {
  it("finds the days without a reading inside the data and the day that catches up", () => {
    const d = days([
      ["2026-12-01", 5],
      ["2026-12-04", 14],
      ["2026-12-05", 5],
      ["2026-12-07", 9],
    ]);
    expect(gaps(d, "2026-11-01", "2026-12-31")).toEqual({ missing: ["2026-12-02", "2026-12-03", "2026-12-06"], catchUp: ["2026-12-04", "2026-12-07"] });
  });
  it("does not count days before the first or after the last reading", () => {
    expect(
      gaps(
        days([
          ["2026-12-03", 5],
          ["2026-12-04", 5],
        ]),
        "2026-12-01",
        "2026-12-10",
      ),
    ).toEqual({ missing: [], catchUp: [] });
    expect(gaps([], "2026-12-01", "2026-12-10")).toEqual({ missing: [], catchUp: [] });
  });
  it("looks only at the range", () => {
    const d = days([
      ["2026-11-01", 5],
      ["2026-12-01", 5],
      ["2026-12-02", 5],
    ]);
    expect(gaps(d, "2026-12-01", "2026-12-31").missing).toEqual([]);
  });
});

describe("project", () => {
  const series = (from: number, to: number, kwh: number, month = "2026-12"): [string, number][] => Array.from({ length: to - from + 1 }, (_, i) => [`${month}-${String(from + i).padStart(2, "0")}`, kwh]);

  it("is undefined without a reading", () => {
    expect(project([], "2026-12-10", "month")).toBeUndefined();
    expect(project(days([["2026-12-20", 5]]), "2026-12-10", "month")).toBeUndefined();
  });

  it("projects with the average of the month so far", () => {
    // 10 days: 5 kWh a day for the first 5, 15 for the next 5: 100 kWh, 10 a day, 21 days left
    const d = days([...series(1, 5, 5), ...series(6, 10, 15)]);
    const p = project(d, "2026-12-11", "month")!;
    expect(p).toMatchObject({ lastDate: "2026-12-10", monthToDate: 100, elapsed: 10, remaining: 21, perDay: 10, projected: 310, method: "month" });
  });

  it("projects with the average of the last 7 days", () => {
    const d = days([...series(1, 5, 5), ...series(6, 10, 15)]);
    const p = project(d, "2026-12-11", "week")!;
    // days 4..10: 5, 5, then 15 x 5 = 85 over 7 days
    expect(p.perDay).toBeCloseTo(85 / 7);
    expect(p.projected).toBeCloseTo(100 + (85 / 7) * 21);
    expect(p.method).toBe("week");
  });

  it("uses the days there are when fewer than 7 have a reading", () => {
    const p = project(days(series(1, 3, 6)), "2026-12-04", "week")!;
    expect(p).toMatchObject({ perDay: 6, monthToDate: 18, projected: 18 + 6 * 28 });
  });

  it("takes the last 7 days from the previous month on the first days of a month", () => {
    const d = days([...series(25, 30, 10, "2026-11"), ["2026-12-01", 4]]);
    const week = project(d, "2026-12-02", "week")!;
    // 30 Nov back to 25 Nov (6 days of 10) and 1 Dec (4): 64 over 7 days
    expect(week.perDay).toBeCloseTo(64 / 7);
    expect(week.monthToDate).toBe(4);
    expect(week.elapsed).toBe(1);
    expect(project(d, "2026-12-02", "month")!.perDay).toBe(4);
  });

  it("falls back to the week while the month has no reading yet", () => {
    const d = days(series(24, 30, 10, "2026-11"));
    const p = project(d, "2026-12-01", "month")!;
    expect(p).toMatchObject({ monthToDate: 0, elapsed: 0, remaining: 31, perDay: 10, projected: 310, method: "week" });
  });

  it("counts the days after the last reading as left (EVN is a day late)", () => {
    const p = project(days(series(1, 9, 10)), "2026-12-10", "month")!;
    expect(p).toMatchObject({ elapsed: 9, remaining: 22, projected: 310 });
  });

  it("is the actual total at the end of the month", () => {
    const p = project(days(series(1, 31, 2)), "2026-12-31", "month")!;
    expect(p).toMatchObject({ remaining: 0, projected: 62 });
  });
});

describe("alert thresholds", () => {
  it("finds the next threshold and what is left", () => {
    expect(nextAlert([300, 200], 154.5)).toEqual({ at: 200, left: 45.5 });
    expect(nextAlert([200, 300], 200)).toEqual({ at: 300, left: 100 });
    expect(nextAlert([200, 300], 300)).toBeUndefined();
    expect(nextAlert([], 10)).toBeUndefined();
  });

  it("tells which thresholds the projected month would pass", () => {
    expect(projectedAlerts([300, 100, 200], 200)).toEqual({ passed: [100, 200], clear: [300] });
    expect(projectedAlerts([], 200)).toEqual({ passed: [], clear: [] });
  });
});

describe("monthAverage", () => {
  const day = (date: string, average?: number) => ({ date, kwh: 5, average }) as Day;
  it("is the average of the last reading of the month that has one", () => {
    const days = [day("2026-11-01", 5), day("2026-11-02", 6), day("2026-11-30"), day("2026-12-01", 7)];
    expect(monthAverage(days, "2026-11")).toBe(6);
    expect(monthAverage(days, "2026-12")).toBe(7);
  });
  it("is undefined when no day of the month has one", () => {
    expect(monthAverage([day("2026-11-01")], "2026-11")).toBeUndefined();
    expect(monthAverage([], "2026-11")).toBeUndefined();
  });
});

describe("monthly history", () => {
  const mrec = (periodStart: string, quantity: number | string, over: Record<string, unknown> = {}): IntegrationRecord => ({
    id: "",
    connectionId: "c1",
    dataset: "monthly",
    kind: "usage",
    externalKey: `${over.meterId ?? "m1"}-${periodStart}`,
    payloadJson: JSON.stringify({ meterId: "m1", granularity: "month", periodStart, quantity, unit: "kWh", ...over }),
  });

  it("reads a month record and refuses the days, the invoices and the broken ones", () => {
    expect(parseMonthUsage(mrec("2026-11-01", 161, { costMinor: 356107 }))).toEqual({ meterId: "m1", month: "2026-11", kwh: 161, costMinor: 356107 });
    expect(parseMonthUsage(mrec("2026-11-01", "161"))?.kwh).toBe(161);
    expect(parseMonthUsage(mrec("2026-11-01", 3, { granularity: "day" }))).toBeUndefined();
    expect(parseMonthUsage(mrec("2026-11-01", -1))).toBeUndefined();
    expect(parseMonthUsage(mrec("November", 3))).toBeUndefined();
    expect(parseMonthUsage({ ...mrec("2026-11-01", 3), kind: "invoice" })).toBeUndefined();
    expect(parseMonthUsage({ ...mrec("2026-11-01", 3), payloadJson: "{" })).toBeUndefined();
  });

  it("keeps one entry per meter and month, and adds the meters of a month", () => {
    const usage = monthUsageOf([mrec("2026-11-01", 100), mrec("2026-11-01", 120), mrec("2026-11-01", 30, { meterId: "m2" }), mrec("2026-10-01", 80)]);
    expect(monthly(usage)).toEqual([
      { month: "2026-10", kwh: 80, costMinor: undefined },
      { month: "2026-11", kwh: 150, costMinor: undefined },
    ]);
    expect(monthly(usage, "m2")).toEqual([{ month: "2026-11", kwh: 30, costMinor: undefined }]);
  });

  it("pairs each of the last 12 months with the same month a year before, over the end of a year", () => {
    const months = [
      { month: "2025-12", kwh: 154 },
      { month: "2025-11", kwh: 170 },
      { month: "2026-11", kwh: 161 },
      { month: "2026-01", kwh: 249 },
      { month: "2025-01", kwh: 259 },
    ].sort((a, b) => a.month.localeCompare(b.month));
    const pairs = yearComparison(months, "2026-12");
    expect(pairs).toHaveLength(12);
    // the latest month with a figure, not the month of today (a bill is known a month late)
    expect(pairs[11]).toEqual({ month: "2026-11", previousMonth: "2025-11", current: 161, previous: 170 });
    expect(pairs[0]).toEqual({ month: "2025-12", previousMonth: "2024-12", current: 154, previous: undefined });
    expect(pairs[2]).toMatchObject({ month: "2026-02", current: undefined, previous: undefined });
    expect(pairs[1]).toMatchObject({ month: "2026-01", current: 249, previous: 259 });
  });

  it("does not look past the month of today, and is empty without a figure", () => {
    expect(yearComparison([{ month: "2027-03", kwh: 5 }], "2026-12")).toEqual([]);
    expect(yearComparison([], "2026-12")).toEqual([]);
    expect(
      yearComparison(
        [
          { month: "2026-05", kwh: 5 },
          { month: "2027-03", kwh: 9 },
        ],
        "2026-12",
      )[11],
    ).toMatchObject({ month: "2026-05", current: 5 });
  });
});
