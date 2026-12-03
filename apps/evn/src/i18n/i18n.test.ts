import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import en from "./en.json";
import vi from "./vi.json";
import i18n, { languages } from "./index";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" && v !== null ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

/** Placeholders like {{email}} and tags like <strong> of a text. */
function tokens(text: string): string[] {
  return (text.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? []).sort();
}

function flat(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.fromEntries(Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" && v !== null ? Object.entries(flat(v as Record<string, unknown>, `${prefix}${k}.`)) : [[`${prefix}${k}`, String(v)]])));
}

describe("translations", () => {
  it("have the same keys in every language", () => {
    expect(keys(vi).sort()).toEqual(keys(en).sort());
  });

  it("keep the same placeholders and tags", () => {
    const e = flat(en);
    const v = flat(vi);
    for (const k of Object.keys(e)) expect(tokens(v[k] ?? ""), k).toEqual(tokens(e[k] ?? ""));
  });

  it("have no empty text", () => {
    for (const [k, v] of [...Object.entries(flat(en)), ...Object.entries(flat(vi))]) expect(v.trim(), k).not.toBe("");
  });

  it("lists the languages that have resources", () => {
    expect(languages.map((l) => l.code)).toEqual(["en", "vi"]);
  });

  it("switches the language, sets <html lang> and remembers the choice", async () => {
    await i18n.changeLanguage("vi");
    expect(i18n.t("nav.forecast")).toBe("Dự báo");
    expect(document.documentElement.lang).toBe("vi");
    expect(window.localStorage.getItem("lang")).toBe("vi");
    await i18n.changeLanguage("en");
    expect(i18n.t("nav.forecast")).toBe("Forecast");
    expect(document.documentElement.lang).toBe("en");
  });

  it("uses the base language of a regional one and falls back to English", async () => {
    await i18n.changeLanguage("vi-VN");
    expect(i18n.t("nav.forecast")).toBe("Dự báo");
    await i18n.changeLanguage("fr");
    expect(i18n.t("nav.forecast")).toBe("Forecast");
  });
});

describe("the keys the code asks for", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? (f === "i18n" ? [] : files(p)) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : [];
    });

  it("exist in both languages (a typo would show the key to the user)", () => {
    const missing: string[] = [];
    for (const f of files(join(process.cwd(), "src"))) {
      for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*(["'])([\w.]+)\1/g)) {
        for (const lang of ["en", "vi"]) if (!i18n.exists(m[2]!, { lng: lang, fallbackLng: false })) missing.push(`${lang}: ${m[2]} (${f.split("/src/")[1]})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has a text for the dynamic ones", () => {
    const dynamic = ["upToInvalid", "upToNotIncreasing", "priceInvalid", "vatInvalid"].map((x) => `evn.settings.issues.${x}`);
    for (const lang of ["en", "vi"]) for (const k of dynamic) expect(i18n.exists(k, { lng: lang, fallbackLng: false }), `${lang}: ${k}`).toBe(true);
  });
});
