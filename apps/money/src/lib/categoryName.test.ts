import { categoryName, categoryNames } from "./categoryName";

const builtIn = (key: string, lang: string) => (key === "food" && lang === "vi" ? "Ăn uống" : undefined);
const cat = (over: Partial<Parameters<typeof categoryName>[0]>) => ({ names: {}, systemKey: "", defaultName: "Food", ...over });

describe("categoryName", () => {
  it("prefers the name given for the language", () => {
    expect(categoryName(cat({ systemKey: "food", names: { vi: "Đồ ăn" } }), "vi", builtIn)).toBe("Đồ ăn");
  });
  it("then the built-in translation of a system category", () => {
    expect(categoryName(cat({ systemKey: "food" }), "vi", builtIn)).toBe("Ăn uống");
  });
  it("then the default name", () => {
    expect(categoryName(cat({ systemKey: "food" }), "en", builtIn)).toBe("Food");
    expect(categoryName(cat({ names: { vi: "Đồ ăn" } }), "en", builtIn)).toBe("Food");
  });
  it("falls back for an unknown language", () => {
    expect(categoryName(cat({ systemKey: "food", names: { vi: "Đồ ăn" } }), "fr", builtIn)).toBe("Food");
  });
  it("does not translate a user category that has the name of a default one", () => {
    expect(categoryName(cat({}), "vi", builtIn)).toBe("Food");
  });
  it("lists every name for the search", () => {
    expect(categoryNames({ name: "Ăn uống", defaultName: "Food", names: { vi: "Đồ ăn" } })).toEqual(["ăn uống", "food", "đồ ăn"]);
  });
});
