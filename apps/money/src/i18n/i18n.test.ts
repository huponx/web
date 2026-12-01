import { DEFAULT_CATEGORY_NAMES } from "@huponx/ui-kit";
import en from "./en.json";
import vi from "./vi.json";
import { SYSTEM_CATEGORY_KEYS } from "../lib/systemCategories";
import i18n, { languages } from "./index";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

/** Placeholders like {{email}} and tags like <strong> of a text. */
function tokens(text: string): string[] {
  return (text.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? []).sort();
}

function flat(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === "object" && v !== null ? Object.entries(flat(v as Record<string, unknown>, `${prefix}${k}.`)) : [[`${prefix}${k}`, String(v)]],
    ),
  );
}

describe("translations", () => {
  it("have the same keys in every language", () => {
    expect(keys(vi).sort()).toEqual(keys(en).sort());
  });

  it("translate every system category, and only those", () => {
    for (const l of Object.values(DEFAULT_CATEGORY_NAMES)) expect(Object.keys(l).sort()).toEqual([...SYSTEM_CATEGORY_KEYS].sort());
  });

  it("keep the same placeholders and tags", () => {
    const e = flat(en);
    const v = flat(vi);
    for (const k of Object.keys(e)) expect(tokens(v[k] ?? "")).toEqual(tokens(e[k] ?? ""));
  });

  it("lists the languages that have resources", () => {
    expect(languages.map((l) => l.code)).toEqual(["en", "vi"]);
  });

  it("switches the language, sets <html lang> and remembers the choice", async () => {
    await i18n.changeLanguage("vi");
    expect(i18n.t("nav.accounts")).toBe("Tài khoản");
    expect(document.documentElement.lang).toBe("vi");
    expect(window.localStorage.getItem("lang")).toBe("vi");
    await i18n.changeLanguage("en");
    expect(i18n.t("nav.accounts")).toBe("Accounts");
    expect(document.documentElement.lang).toBe("en");
  });

  it("uses the base language of a regional one and falls back to English", async () => {
    await i18n.changeLanguage("vi-VN");
    expect(i18n.t("nav.accounts")).toBe("Tài khoản");
    await i18n.changeLanguage("fr");
    expect(i18n.t("nav.accounts")).toBe("Accounts");
  });
});
