import { screen } from "@testing-library/react";
import { renderPage } from "../test-utils";
import { More } from "./More";

describe("more", () => {
  it("links the pages that are not in the bottom bar of a phone", async () => {
    renderPage(<More />, { url: "more" });
    expect(await screen.findByRole("heading", { name: "More" })).toBeTruthy();
    const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
    expect(href("Accounts")).toBe("/w/w1/accounts");
    expect(href("Workspace")).toBe("/w/w1/workspace");
    expect(href("Settings")).toBe("/w/w1/settings");
  });
});
