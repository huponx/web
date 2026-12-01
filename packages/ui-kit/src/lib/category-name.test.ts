import { categoryName, categoryNames, DEFAULT_CATEGORY_NAMES } from "./category-name";

const cat = (over: Partial<Parameters<typeof categoryName>[0]>) => ({ names: {}, systemKey: "", defaultName: "Food", ...over });

describe("categoryName", () => {
  it("prefers the name given for the language", () => {
    expect(categoryName(cat({ systemKey: "food", names: { vi: "Đồ ăn" } }), "vi")).toBe("Đồ ăn");
  });
  it("then the built-in translation of a system category", () => {
    expect(categoryName(cat({ systemKey: "food" }), "vi")).toBe("Ăn uống");
  });
  it("then the default name", () => {
    expect(categoryName(cat({ systemKey: "food" }), "en")).toBe("Food");
    expect(categoryName(cat({ names: { vi: "Đồ ăn" } }), "en")).toBe("Food");
  });
  it("falls back for an unknown language", () => {
    expect(categoryName(cat({ systemKey: "food", names: { vi: "Đồ ăn" } }), "fr")).toBe("Food");
  });
  it("does not translate a user category that has the name of a default one", () => {
    expect(categoryName(cat({}), "vi")).toBe("Food");
  });
  it("lists every name for the search", () => {
    expect(categoryNames({ name: "Ăn uống", defaultName: "Food", names: { vi: "Đồ ăn" } })).toEqual(["ăn uống", "food", "đồ ăn"]);
  });
  it("has the same keys in every language", () => {
    const [en, ...rest] = Object.values(DEFAULT_CATEGORY_NAMES).map((l) => Object.keys(l).sort());
    for (const k of rest) expect(k).toEqual(en);
  });
});
