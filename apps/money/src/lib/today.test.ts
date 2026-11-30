import { todayIn } from "./today";

describe("todayIn", () => {
  const at = new Date("2026-11-15T20:00:00Z");

  it("is the day of the time zone, not of the device", () => {
    expect(todayIn("Asia/Ho_Chi_Minh", at)).toBe("2026-11-16");
    expect(todayIn("America/Los_Angeles", at)).toBe("2026-11-15");
  });

  it("falls back to the device day for an unknown zone", () => {
    expect(todayIn("Mars/Olympus", at)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
