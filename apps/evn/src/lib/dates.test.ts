import { addDays, daysInMonth, diffDays, eachDay, lastMonths, monthEnd, shiftMonth } from "./dates";

describe("dates", () => {
  it("moves days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-11-30", "2026-12-03")).toBe(3);
  });
  it("knows the length of a month", () => {
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-12")).toBe(31);
    expect(monthEnd("2026-11")).toBe("2026-11-30");
  });
  it("lists days and months", () => {
    expect(eachDay("2026-12-30", "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(eachDay("2026-12-02", "2026-12-01")).toEqual([]);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });
});
