import { describe, expect, it } from "vitest";
import { currencyExponent, formatAmount, minorOf, parseMoney } from "./money";

const ok = (m: number) => ({ ok: true, minor: m });

describe("currencyExponent", () => {
  it("knows the decimals of a currency", () => {
    expect(currencyExponent("VND")).toBe(0);
    expect(currencyExponent("USD")).toBe(2);
    expect(currencyExponent("JPY")).toBe(0);
  });
});

describe("parseMoney", () => {
  it("reads plain and grouped numbers", () => {
    expect(parseMoney("45000", "VND")).toEqual(ok(45000));
    expect(parseMoney("45,000", "VND", { locale: "en" })).toEqual(ok(45000));
    expect(parseMoney("1.234.500", "VND", { locale: "vi" })).toEqual(ok(1234500));
    expect(parseMoney("1,234,500", "VND", { locale: "en" })).toEqual(ok(1234500));
  });
  it("reads decimals by the currency and the locale", () => {
    expect(parseMoney("12.50", "USD", { locale: "en" })).toEqual(ok(1250));
    expect(parseMoney("12,5", "USD", { locale: "vi" })).toEqual(ok(1250));
    expect(parseMoney("1,234.56", "USD", { locale: "en" })).toEqual(ok(123456));
    // a currency without decimals never has a decimal part: "1.5" is grouping
    expect(parseMoney("1.500", "VND", { locale: "en" })).toEqual(ok(1500));
  });
  it("reads the shorthand only when it is turned on", () => {
    expect(parseMoney("45k", "VND", { shorthand: true })).toEqual(ok(45000));
    expect(parseMoney("1.5tr", "VND", { shorthand: true })).toEqual(ok(1_500_000));
    expect(parseMoney("1,5tr", "VND", { shorthand: true })).toEqual(ok(1_500_000));
    expect(parseMoney("2m", "VND", { shorthand: true })).toEqual(ok(2_000_000));
    expect(parseMoney("3k", "USD", { shorthand: true })).toEqual(ok(300_000));
    expect(parseMoney("45k", "VND")).toEqual({ ok: false });
  });
  it("rounds to the minor unit and refuses what is not a number", () => {
    expect(parseMoney("0.005", "USD", { locale: "en" })).toEqual(ok(1));
    expect(parseMoney("", "VND")).toEqual({ ok: false });
    expect(parseMoney("abc", "VND")).toEqual({ ok: false });
    expect(parseMoney("k", "VND", { shorthand: true })).toEqual({ ok: false });
    expect(parseMoney("1.2.3k", "VND", { shorthand: true })).toEqual({ ok: false });
  });
});

describe("formatAmount and minorOf", () => {
  it("groups by the locale", () => {
    expect(formatAmount(1234500, "VND", "en")).toBe("1,234,500");
    expect(formatAmount(1250, "USD", "en")).toBe("12.50");
  });
  it("reads an int64 string", () => {
    expect(minorOf("1234")).toBe(1234);
    expect(minorOf(undefined)).toBe(0);
    expect(minorOf("")).toBe(0);
  });
});
