import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Report } from "../billApi";
import { fakeApi, renderPage } from "../test-utils";
import { Reports } from "./Reports";

const side = (currency: string, total: number, paid: number) => ({ currency, total, paid, remaining: total - paid, overdue: 0, billCount: 2 });

const report: Report = {
  month: "2026-12",
  payable: [side("VND", 3_000_000, 1_000_000), side("USD", 5_000, 0)],
  receivable: [side("VND", 800_000, 0)],
  byCategory: [
    { financeCategoryId: "c1", direction: "payable", currency: "VND", total: 2_000_000, paid: 1_000_000 },
    { financeCategoryId: "", direction: "payable", currency: "VND", total: 1_000_000, paid: 0 },
    { financeCategoryId: "c1", direction: "payable", currency: "USD", total: 5_000, paid: 0 },
  ],
  byKind: [
    { kind: "recurring", direction: "payable", currency: "VND", total: 2_500_000 },
    { kind: "one_time", direction: "payable", currency: "VND", total: 500_000 },
  ],
  trend: [
    { month: "2026-11", direction: "payable", currency: "VND", total: 2_000_000, paid: 2_000_000 },
    { month: "2026-12", direction: "payable", currency: "VND", total: 3_000_000, paid: 1_000_000 },
  ],
  byMember: [
    { userId: "ann", direction: "payable", currency: "VND", total: 2_000_000, paid: 0 },
    { userId: "bob", direction: "payable", currency: "VND", total: 1_000_000, paid: 0 },
  ],
  discounts: [
    { direction: "payable", currency: "VND", discount: 150_000 },
    { direction: "receivable", currency: "VND", discount: 20_000 },
  ],
};

describe("reports", () => {
  it("shows one currency at a time and never adds them", async () => {
    const user = userEvent.setup();
    renderPage(<Reports />, { url: "reports", api: fakeApi({ report: async () => report }) });
    await screen.findByRole("heading", { name: "By category" });
    expect(screen.getAllByText("₫2,000,000").length).toBeGreaterThan(0);
    expect(screen.queryByText("$50.00")).toBeNull();
    expect(screen.getByTestId("side-payable-VND")).toHaveTextContent("₫3,000,000");
    expect(screen.queryByTestId("side-payable-USD")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "USD" }));
    expect(await screen.findByTestId("side-payable-USD")).toHaveTextContent("$50.00");
    expect(screen.queryByTestId("side-payable-VND")).toBeNull();
  });

  it("splits by category with 'Other' for none, by recurring or one-time, and by member in a family", async () => {
    renderPage(<Reports />, { url: "reports", api: fakeApi({ report: async () => report }), family: true });
    expect(await screen.findByText("Other")).toBeTruthy();
    expect(screen.getByText("Recurring")).toBeTruthy();
    expect(screen.getByText("One-time")).toBeTruthy();
    expect(screen.getByText("Ann")).toBeTruthy();
    expect(screen.getByText("Bob")).toBeTruthy();
  });

  it("keeps the discounts apart, per currency and kind, out of the totals", async () => {
    renderPage(<Reports />, { url: "reports", api: fakeApi({ report: async () => report }) });
    const card = await screen.findByTestId("discounts");
    const rows = within(card).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(["To payVND₫150,000", "To collectVND₫20,000"]);
  });

  it("asks for the month and the months of the trend", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ report: async () => report });
    renderPage(<Reports />, { url: "reports", api });
    await screen.findByTestId("discounts");
    expect(api.report.mock.calls[0]![1]).toBe(6);
    await user.click(screen.getByRole("radio", { name: "12 months" }));
    await vi.waitFor(() => expect(api.report.mock.calls.at(-1)![1]).toBe(12));
  });

  it("says so when there is nothing", async () => {
    renderPage(<Reports />, { url: "reports" });
    expect((await screen.findAllByText("Nothing this month.")).length).toBe(2);
    expect(screen.getByText("No discounts this month.")).toBeTruthy();
  });
});
