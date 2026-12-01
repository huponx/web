import { CATEGORY_COLOURS, CATEGORY_ICONS } from "@huponx/ui-kit";
import en from "../i18n/en.json";
import vi from "../i18n/vi.json";

describe("categoryIcon", () => {
  it("labels every icon and colour in every language", () => {
    for (const l of [en, vi]) {
      for (const k of Object.keys(CATEGORY_ICONS)) expect((l.categories.icons as Record<string, string>)[k]).toBeTruthy();
      for (const k of Object.keys(CATEGORY_COLOURS).filter(Boolean)) expect((l.categories.colours as Record<string, string>)[k]).toBeTruthy();
    }
  });
});
