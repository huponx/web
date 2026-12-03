import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../i18n";
import { fakeApi, mkBill, mkPayment, renderPage } from "../test-utils";
import { Dashboard } from "./Dashboard";

const side = (currency: string, total: number, paid: number, overdue = 0) => ({ currency, total, paid, remaining: total - paid, overdue, billCount: 2 });

describe("dashboard", () => {
  it("shows what is to pay and to collect apart, each currency on its own, never added", async () => {
    const api = fakeApi({
      overview: async () => ({
        month: "2026-12",
        payable: [side("VND", 3_000_000, 1_000_000, 500_000), side("USD", 12_000, 0)],
        receivable: [side("VND", 700_000, 700_000)],
        upcoming: [mkBill()],
        needsAttention: 0,
        today: "2026-12-02",
      }),
    });
    renderPage(<Dashboard />, { url: "dashboard", api });
    const payable = await screen.findByTestId("side-payable");
    expect(within(screen.getByTestId("side-payable-VND")).getByText("₫3,000,000")).toBeTruthy();
    expect(within(screen.getByTestId("side-payable-VND")).getByText("₫500,000")).toBeTruthy();
    expect(within(payable).getByTestId("side-payable-USD")).toHaveTextContent("$120.00");
    expect(within(screen.getByTestId("side-receivable")).getByTestId("side-receivable-VND")).toHaveTextContent("₫700,000");
    expect(within(screen.getByTestId("upcoming")).getByText("Electricity")).toBeTruthy();
  });

  it("lists what needs a decision and sends the decision", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ reviews: async () => [{ bill: mkBill(), payment: mkPayment({ state: "voided", reviewReason: "currency_mismatch" }) }] });
    renderPage(<Dashboard />, { url: "dashboard", api });
    const box = await screen.findByTestId("needs-attention");
    expect(within(box).getByText("The restored transaction has another currency than the bill.")).toBeTruthy();
    await user.click(within(box).getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(api.resolvePayment).toHaveBeenCalledWith("p1", expect.any(String), "accept"));
  });

  it("tells the recent activity in words, with the code itself for an action it does not know", async () => {
    const api = fakeApi({
      activity: async () => [
        { id: "1", billId: "b1", billName: "Electricity", actorId: "ann", action: "payment.recorded", at: "2026-12-01T10:00:00Z", detail: {} },
        { id: "2", billId: "b1", billName: "Electricity", actorId: "ann", action: "something_new", at: "2026-12-01T11:00:00Z", detail: {} },
        { id: "3", billId: "b1", billName: "Electricity", actorId: "", action: "payment.finance_voided", at: "2026-12-01T12:00:00Z", detail: {} },
      ],
    });
    renderPage(<Dashboard />, { url: "dashboard", api });
    const items = within(await screen.findByTestId("activity")).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("You recorded a payment on Electricity");
    expect(items[1]).toHaveTextContent("You: something_new Electricity");
    // nobody did it (a Finance event): a sentence of its own, not "The system ..."
    expect(items[2]).toHaveTextContent("The Finance transaction of a payment on Electricity was deleted");
    expect(within(items[2]!).getByRole("link", { name: "Electricity" })).toBeTruthy();
    await i18n.changeLanguage("vi");
    expect(await screen.findByText(/đã ghi nhận một khoản trả cho/)).toBeTruthy();
    expect(screen.getByText(/Giao dịch trong Tài chính của một khoản trả cho/)).toBeTruthy();
  });

  it("shows an error of the server in the language of the app", async () => {
    await i18n.changeLanguage("vi");
    const { apiError } = await import("../test-utils");
    const api = fakeApi({ overview: async () => Promise.reject(apiError("not_a_member", "You are not a member.", "forbidden")) });
    renderPage(<Dashboard />, { url: "dashboard", api, lang: "vi" });
    expect(await screen.findByText("Người này không phải thành viên của không gian.")).toBeTruthy();
  });

  it("has quick actions that open a new bill of the right kind (hidden on a phone, where the top bar has the button)", async () => {
    const user = userEvent.setup();
    renderPage(<Dashboard />, { url: "dashboard" });
    expect(await screen.findByTestId("quick-actions")).toHaveClass("max-md:hidden");
    await user.click(await screen.findByRole("button", { name: "New bill to collect" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: "To collect" })).toHaveAttribute("aria-checked", "true");
  });
});
