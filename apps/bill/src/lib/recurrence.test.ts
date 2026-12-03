import { partsOf, presetOf, recurrenceText, ruleOf, unitOf } from "./recurrence";

const t = (key: string, o: Record<string, unknown> = {}) => `${key}${Object.keys(o).length ? JSON.stringify(o) : ""}`;

describe("presets", () => {
  it("map to the unit and the step of the plan", () => {
    const custom = { unit: "week" as const, every: 6 };
    expect(unitOf("daily", custom)).toEqual({ unit: "day", every: 1 });
    expect(unitOf("weekly", custom)).toEqual({ unit: "week", every: 1 });
    expect(unitOf("monthly", custom)).toEqual({ unit: "month", every: 1 });
    expect(unitOf("quarterly", custom)).toEqual({ unit: "month", every: 3 });
    expect(unitOf("yearly", custom)).toEqual({ unit: "year", every: 1 });
    expect(unitOf("custom", custom)).toEqual(custom);
  });

  it("are found again from a rule; any other pair is custom", () => {
    expect(presetOf({ unit: "month", every: 3 })).toBe("quarterly");
    expect(presetOf({ unit: "month", every: 2 })).toBe("custom");
    expect(presetOf({ unit: "day", every: 10 })).toBe("custom");
    expect(presetOf({ unit: "year", every: 2 })).toBe("custom");
  });
});

describe("a rule", () => {
  it("keeps only the fields of its unit", () => {
    const f = { dayOfWeek: 5, dayOfMonth: 31, month: 2 };
    expect(ruleOf("week", 2, f)).toEqual({ unit: "week", every: 2, dayOfWeek: 5, dayOfMonth: 0, month: 0 });
    expect(ruleOf("month", 1, f)).toEqual({ unit: "month", every: 1, dayOfWeek: 0, dayOfMonth: 31, month: 0 });
    expect(ruleOf("year", 1, f)).toEqual({ unit: "year", every: 1, dayOfWeek: 0, dayOfMonth: 31, month: 2 });
    expect(ruleOf("day", 3, f)).toEqual({ unit: "day", every: 3, dayOfWeek: 0, dayOfMonth: 0, month: 0 });
  });

  it("reads the parts of a date (Sunday is 0)", () => {
    expect(partsOf("2026-12-06")).toEqual({ dayOfWeek: 0, dayOfMonth: 6, month: 12 });
  });

  it("is told in words", () => {
    expect(recurrenceText(t, "en", ruleOf("month", 1, { dayOfWeek: 0, dayOfMonth: 15, month: 0 }))).toBe('recurrence.preset.monthly recurrence.onDay{"day":"15"}');
    expect(recurrenceText(t, "en", ruleOf("month", 1, { dayOfWeek: 0, dayOfMonth: 31, month: 0 }))).toBe("recurrence.preset.monthly recurrence.onLastDay");
    expect(recurrenceText(t, "en", ruleOf("day", 10, { dayOfWeek: 0, dayOfMonth: 0, month: 0 }))).toBe('recurrence.everyN{"every":10,"unit":"recurrence.units.day"}');
  });
});
