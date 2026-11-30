import { applyOrder, move } from "./order";

const apps = ["a", "b", "c"].map((url) => ({ url }));

describe("applyOrder", () => {
  it("puts the named apps first, the rest in config order", () => {
    expect(applyOrder(apps, ["c", "a"]).map((a) => a.url)).toEqual(["c", "a", "b"]);
  });
  it("ignores unknown urls and keeps config order without an order", () => {
    expect(applyOrder(apps, ["x", "b"]).map((a) => a.url)).toEqual(["b", "a", "c"]);
    expect(applyOrder(apps, []).map((a) => a.url)).toEqual(["a", "b", "c"]);
  });
});

describe("move", () => {
  it("moves up and down", () => {
    expect(move(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
  });
  it("does not move past the ends or an unknown url", () => {
    expect(move(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    expect(move(["a", "b"], "z", 1)).toEqual(["a", "b"]);
  });
});
