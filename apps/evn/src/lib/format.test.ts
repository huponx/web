import { shortDay, shortMonth } from "./format";

describe("the labels under the bars follow the language", () => {
  it("writes the day and the month with two digits in the order of the language", () => {
    expect(shortDay("2026-11-01", "vi")).toBe("01/11");
    expect(shortDay("2026-11-19", "vi")).toBe("19/11");
    expect(shortDay("2026-11-01", "en")).toBe("11/01");
    expect(shortDay("2026-11-19", "en")).toBe("11/19");
  });

  it("writes the month and the year with two digits", () => {
    expect(shortMonth("2026-11", "vi")).toBe("11/26");
    expect(shortMonth("2026-03", "en")).toBe("03/26");
    expect(shortMonth("2026-03", "vi")).toBe("03/26");
  });

  it("does not move with the time zone of the device", () => {
    const tz = process.env.TZ;
    for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      process.env.TZ = zone;
      expect(shortDay("2026-11-01", "vi")).toBe("01/11");
    }
    process.env.TZ = tz;
  });
});
