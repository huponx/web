import { describe, expect, it } from "vitest";
import { withWorkspace } from "./appLink";

describe("withWorkspace", () => {
  it("adds the workspace to the address of an app", () => {
    expect(withWorkspace("https://money.example.com", "w1")).toBe("https://money.example.com/?workspace=w1");
    expect(withWorkspace("https://money.example.com/x?a=1", "w 2")).toBe("https://money.example.com/x?a=1&workspace=w+2");
  });
  it("keeps the address when there is no workspace", () => {
    expect(withWorkspace("https://money.example.com", undefined)).toBe("https://money.example.com");
  });
  it("works for a relative address", () => {
    expect(withWorkspace("/money", "w1")).toBe("/money?workspace=w1");
  });
});
