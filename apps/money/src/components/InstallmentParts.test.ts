import { describe, expect, it } from "vitest";
import { nextDueOn } from "./InstallmentParts";

describe("nextDueOn", () => {
  it("is the next time the day comes, today included", () => {
    expect(nextDueOn("2026-11-15", 20)).toBe("2026-11-20");
    expect(nextDueOn("2026-11-15", 15)).toBe("2026-11-15");
    expect(nextDueOn("2026-11-15", 5)).toBe("2026-12-05");
    expect(nextDueOn("2026-12-20", 5)).toBe("2027-01-05");
  });
  it("gives the last day of a month that does not have the day", () => {
    expect(nextDueOn("2026-02-01", 31)).toBe("2026-02-28");
    expect(nextDueOn("2026-02-28", 30)).toBe("2026-02-28");
    expect(nextDueOn("2026-03-01", 31)).toBe("2026-03-31");
  });
});
