import { afterEach, describe, expect, it, vi } from "vitest";
import { canonicalTimeZone, timeZoneOptions } from "./time-zones";

afterEach(() => vi.restoreAllMocks());

describe("time zones", () => {
  it("names a zone the current way", () => {
    expect(canonicalTimeZone("Asia/Saigon")).toBe("Asia/Ho_Chi_Minh");
    expect(canonicalTimeZone("Asia/Ho_Chi_Minh")).toBe("Asia/Ho_Chi_Minh");
    expect(canonicalTimeZone("Europe/Paris")).toBe("Europe/Paris");
  });

  it("lists the same zones whichever spelling the browser has", () => {
    const supported = vi.fn(() => ["Europe/Paris", "Asia/Saigon", "Asia/Calcutta"]);
    vi.spyOn(Intl, "supportedValuesOf" as never).mockImplementation(supported as never);
    expect(timeZoneOptions()).toEqual(["Asia/Ho_Chi_Minh", "Asia/Kolkata", "Europe/Paris"]);
    vi.spyOn(Intl, "supportedValuesOf" as never).mockImplementation((() => ["Asia/Ho_Chi_Minh", "Asia/Kolkata", "Europe/Paris"]) as never);
    expect(timeZoneOptions()).toEqual(["Asia/Ho_Chi_Minh", "Asia/Kolkata", "Europe/Paris"]);
  });

  it("adds the current zone when the browser lacks it, under its current name", () => {
    vi.spyOn(Intl, "supportedValuesOf" as never).mockImplementation((() => ["Europe/Paris"]) as never);
    expect(timeZoneOptions("Asia/Saigon")).toEqual(["Asia/Ho_Chi_Minh", "Europe/Paris"]);
  });
});
