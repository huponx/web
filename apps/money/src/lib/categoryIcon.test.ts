import en from "../i18n/en.json";
import vi from "../i18n/vi.json";
import { CATEGORY_COLOURS, CATEGORY_ICONS, CATEGORY_LINES, colourClasses, iconOf, lineClasses, SYSTEM_COLOUR, SYSTEM_ICON } from "./categoryIcon";
import { SYSTEM_CATEGORY_KEYS } from "./systemCategories";

const c = (over: object) => ({ icon: "", colour: "", systemKey: "", ...over });

describe("categoryIcon", () => {
  it("prefers its own icon, then the system one, then a tag", () => {
    expect(iconOf(c({ icon: "car", systemKey: "food" }))).toBe(CATEGORY_ICONS.car);
    expect(iconOf(c({ systemKey: "food" }))).toBe(CATEGORY_ICONS.utensils);
    expect(iconOf(c({}))).toBe(CATEGORY_ICONS.tag);
  });
  it("falls back on an unknown stored icon", () => {
    expect(iconOf(c({ icon: "rocket", systemKey: "bills" }))).toBe(CATEGORY_ICONS.receipt);
    expect(iconOf(c({ icon: "toString" }))).toBe(CATEGORY_ICONS.tag);
  });
  it("prefers its own colour, then the system one, then the primary", () => {
    expect(colourClasses(c({ colour: "red", systemKey: "food" }))).toBe(CATEGORY_COLOURS.red);
    expect(colourClasses(c({ systemKey: "food" }))).toBe(CATEGORY_COLOURS.orange);
    expect(colourClasses(c({}))).toBe(CATEGORY_COLOURS[""]);
    expect(colourClasses(c({ colour: "magenta" }))).toBe(CATEGORY_COLOURS[""]);
  });
  it("gives every system category an icon and a colour that exist", () => {
    for (const k of SYSTEM_CATEGORY_KEYS) {
      expect(CATEGORY_ICONS[SYSTEM_ICON[k]!]).toBeDefined();
      expect(CATEGORY_COLOURS[SYSTEM_COLOUR[k]!]).toBeDefined();
    }
  });
  it("has a line for every colour, and the line of a category is the colour of its icon", () => {
    expect(Object.keys(CATEGORY_LINES).sort()).toEqual(Object.keys(CATEGORY_COLOURS).sort());
    expect(lineClasses(c({ systemKey: "food" }))).toBe(CATEGORY_LINES.orange);
    expect(lineClasses(c({ colour: "blue", systemKey: "food" }))).toBe(CATEGORY_LINES.blue);
    expect(lineClasses(c({}))).toBe(CATEGORY_LINES[""]);
  });
  it("labels every icon and colour in every language", () => {
    for (const l of [en, vi]) {
      for (const k of Object.keys(CATEGORY_ICONS)) expect((l.categories.icons as Record<string, string>)[k]).toBeTruthy();
      for (const k of Object.keys(CATEGORY_COLOURS).filter(Boolean)) expect((l.categories.colours as Record<string, string>)[k]).toBeTruthy();
    }
  });
});
