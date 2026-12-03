import { screen } from "@testing-library/react";
import { renderPage, WRITE } from "../test-utils";
import { More } from "./More";

describe("more", () => {
  it("links the pages that are not in the bottom bar of a phone", async () => {
    renderPage(<More />, { url: "more" });
    expect(await screen.findByRole("heading", { name: "More" })).toBeTruthy();
    const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
    expect(href("Calendar")).toBe("/w/w1/calendar");
    expect(href("Recurring")).toBe("/w/w1/recurring");
    expect(href("Workspace")).toBe("/w/w1/workspace");
    expect(href("Settings")).toBe("/w/w1/settings");
    expect(screen.queryByRole("link", { name: "Integrations" })).toBeNull();
  });

  it("has a tile for the integrations when the user may use them", async () => {
    renderPage(<More />, { url: "more", perms: [...WRITE, "integration:connection:use"] });
    expect((await screen.findByRole("link", { name: "Integrations" })).getAttribute("href")).toBe("/w/w1/integrations");
  });
});
