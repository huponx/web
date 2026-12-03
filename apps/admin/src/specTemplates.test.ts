import { INVOICE_TEMPLATE, USAGE_TEMPLATE, errorPlace, formatSpec, jsonErrorIndex } from "./specTemplates";

describe("spec editor helpers", () => {
  it("ships templates that are valid JSON the editor can format", () => {
    for (const t of [INVOICE_TEMPLATE, USAGE_TEMPLATE]) {
      expect(() => JSON.parse(t)).not.toThrow();
      expect(jsonErrorIndex(t)).toBeUndefined();
      expect(JSON.parse(formatSpec(t)!)).toEqual(JSON.parse(t));
    }
  });

  it("finds where the text stops being JSON", () => {
    expect(jsonErrorIndex('{"a": 1}')).toBeUndefined();
    expect(jsonErrorIndex('{"a": 1,}')).toBe(8); // the } after the comma
    expect(jsonErrorIndex('{"a": [1, 2')).toBe(11); // stops short: the end of the text
    expect(jsonErrorIndex('{"a" 1}')).toBe(5);
    expect(jsonErrorIndex('{"a": tru}')).toBe(9);
    expect(jsonErrorIndex('{"a": 1} x')).toBe(9);
    expect(jsonErrorIndex("")).toBe(0);
  });

  it("names the line and column", () => {
    expect(errorPlace("whatever", '{"a":1,\n"b": [1,2,}')).toEqual({ line: 2, column: 11 });
    expect(errorPlace("Unexpected token at position 3", "abcdef")).toEqual({ line: 1, column: 4 });
    expect(errorPlace("... (line 4 column 9)", "")).toEqual({ line: 4, column: 9 });
    expect(errorPlace("fine", '{"a":1}')).toBeUndefined();
  });
});
