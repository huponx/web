import { dayGroups, dayName, daysFrom } from "./dayGroups";

describe("dayGroups", () => {
  it("keeps the order and starts a group when the day changes", () => {
    const rows = [
      { d: "2026-12-02", n: 1 },
      { d: "2026-12-02", n: 2 },
      { d: "2026-12-05", n: 3 },
      { d: "2026-12-02", n: 4 },
    ];
    expect(dayGroups(rows, (r) => r.d).map((g) => [g.date, g.items.map((r) => r.n)])).toEqual([
      ["2026-12-02", [1, 2]],
      ["2026-12-05", [3]],
      ["2026-12-02", [4]],
    ]);
    expect(dayGroups([], () => "")).toEqual([]);
  });
});

describe("dayName", () => {
  const words = { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday" };
  it("counts calendar days, across a month and a year", () => {
    expect(daysFrom("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysFrom("2026-03-01", "2026-02-28")).toBe(-1);
  });
  it("names today, tomorrow and yesterday, else the weekday", () => {
    expect(dayName("2026-12-02", "2026-12-02", "en", words)).toBe("Today");
    expect(dayName("2026-12-03", "2026-12-02", "en", words)).toBe("Tomorrow");
    expect(dayName("2026-12-01", "2026-12-02", "en", words)).toBe("Yesterday");
    expect(dayName("2026-12-10", "2026-12-02", "en", words)).toBe("Thursday, December 10");
    expect(dayName("2027-01-04", "2026-12-02", "en", words)).toBe("Monday, January 4, 2027");
  });
});
