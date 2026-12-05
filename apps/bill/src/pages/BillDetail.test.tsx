import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Adjustment, BillDetail as Detail } from "../billApi";
import i18n from "../i18n";
import { apiError, fakeApi, mkBill, mkPayment, READ, renderPage } from "../test-utils";
import { BillDetailPage } from "./BillDetail";

const adj = (over: Partial<Adjustment> = {}): Adjustment => ({
  id: "ad1",
  billId: "b1",
  type: "discount_fixed",
  paymentId: "",
  reversesId: "",
  oldAmount: 1_000_000,
  newAmount: 900_000,
  delta: -100_000,
  origin: "user",
  provisional: false,
  supersededAt: "",
  percentBp: 0,
  reason: "Supplier discount",
  createdBy: "ann",
  createdAt: "2026-12-02T09:00:00Z",
  reversed: false,
  ...over,
});

const detail = (over: Partial<Detail> = {}): Detail => ({ bill: mkBill(), payments: [], adjustments: [], operations: [], ...over });

function open(d: Detail = detail(), opts: Parameters<typeof renderPage>[1] = {}) {
  const api = opts.api ?? fakeApi({ bill: async () => d });
  return renderPage(<BillDetailPage />, { url: "bills/b1", path: "bills/:billId", ...opts, api });
}

describe("bill detail", () => {
  it("shows the amounts, the info and the timeline of payments and adjustments, newest first", async () => {
    open(
      detail({
        bill: mkBill({ amount: 900_000, expected: 1_000_000, paid: 600_000, remaining: 300_000, discount: 100_000, status: "partially_paid" }),
        payments: [mkPayment({ createdAt: "2026-12-01T10:00:00Z" })],
        adjustments: [adj()],
      }),
    );
    expect(await screen.findByRole("heading", { name: "Electricity" })).toBeTruthy();
    expect(screen.getByText("Expected ₫1,000,000 when it was created.")).toBeTruthy();
    expect(within(screen.getByTestId("bill-info")).getByText("EVN")).toBeTruthy();
    const entries = within(screen.getByTestId("timeline")).getAllByRole("listitem");
    expect(entries.map((e) => e.getAttribute("data-testid"))).toEqual(["timeline-adjustment", "timeline-payment"]);
    expect(within(entries[0]!).getByText("Discount (fixed)")).toBeTruthy();
    expect(within(entries[1]!).getByText("Payment ₫600,000")).toBeTruthy();
  });

  it("records a payment with a fixed discount: the preview shows cash, discount and what is left, and the request carries them", async () => {
    const user = userEvent.setup();
    const { api } = open();
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "Fixed" }));
    await user.type(within(dialog).getByLabelText("Discount amount"), "200000");
    // the cash follows the discount until it is typed
    expect(within(dialog).getByLabelText("Amount paid in cash")).toHaveValue("800,000");
    const preview = within(dialog).getByTestId("preview");
    expect(within(preview).getByText("Remaining after").nextSibling).toHaveTextContent("₫0");
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(api.recordPayment).toHaveBeenCalledTimes(1));
    const [billId, key, body] = api.recordPayment.mock.calls[0]!;
    expect(billId).toBe("b1");
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).toMatchObject({ amount: 800_000, discount: { kind: "fixed", value: 200_000 }, accountId: "", method: "cash" });
  });

  it("offers the Finance accounts of the currency, and sends the one chosen; a percent is of what is left", async () => {
    const user = userEvent.setup();
    const { api } = open(detail({ bill: mkBill({ amount: 600_000, remaining: 600_000 }) }));
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("combobox", { name: "Finance account" }));
    await user.click(await screen.findByRole("option", { name: "Wallet" }));
    await user.click(within(dialog).getByRole("radio", { name: "Percent" }));
    await user.type(within(dialog).getByLabelText("Discount percent"), "10");
    expect(within(within(dialog).getByTestId("preview")).getByText("Discount").nextSibling).toHaveTextContent("₫60,000");
    expect(within(dialog).getByLabelText("Amount paid in cash")).toHaveValue("540,000");
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(api.recordPayment).toHaveBeenCalled());
    expect(api.recordPayment.mock.calls[0]![2]).toMatchObject({ amount: 540_000, accountId: "a1", discount: { kind: "percent", value: 1000 } });
  });

  it("offers the account the bill asks for first (set by the connection that imported it), when this person can pay from it", async () => {
    const user = userEvent.setup();
    const { api } = open(detail({ bill: mkBill({ amount: 600_000, remaining: 600_000, defaultAccountId: "a1" }) }));
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("combobox", { name: "Finance account" })).toHaveTextContent("Wallet");
    expect(within(dialog).queryByTestId("not-linked-warning")).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(api.recordPayment).toHaveBeenCalled());
    expect(api.recordPayment.mock.calls[0]![2]).toMatchObject({ accountId: "a1" });
  });

  it("does not offer a default account that is of another currency or that the person cannot use", async () => {
    const user = userEvent.setup();
    open(detail({ bill: mkBill({ amount: 600_000, remaining: 600_000, defaultAccountId: "gone" }) }));
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("not-linked-warning")).toBeTruthy();
  });

  it("warns that nothing is posted to Finance while the payment is not linked to an account, and stops once one is chosen", async () => {
    const user = userEvent.setup();
    open(detail({ bill: mkBill({ amount: 600_000, remaining: 600_000 }) }));
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("not-linked-warning")).toHaveTextContent("no transaction is created in Finance");
    await user.click(within(dialog).getByRole("combobox", { name: "Finance account" }));
    await user.click(await screen.findByRole("option", { name: "Wallet" }));
    expect(within(dialog).queryByTestId("not-linked-warning")).toBeNull();
  });

  it("follows the method to the account chosen (a bank account is a transfer) until the person picks a method", async () => {
    const user = userEvent.setup();
    const acc = (id: string, name: string, type: string) => ({
      id,
      name,
      type,
      liability: false,
      currency: "VND",
      balance: 0,
      opening: 0,
      creditLimit: 0,
      visibility: "shared",
      includeInOverview: true,
      ownerUserId: "ann",
      archived: false,
      canWrite: true,
      canManage: true,
      version: "1",
      allocated: 0,
      available: 0,
    });
    const api = fakeApi({
      bill: async () => detail({ bill: mkBill({ amount: 600_000, remaining: 600_000 }) }),
      accounts: async () => [acc("a1", "Wallet", "cash"), acc("a2", "Bank", "bank"), acc("a3", "Visa", "credit_card")],
    });
    open(detail(), { api });
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    const method = () => within(dialog).getByRole("combobox", { name: "Method" });
    expect(method()).toHaveTextContent("Cash");
    await user.click(within(dialog).getByRole("combobox", { name: "Finance account" }));
    await user.click(await screen.findByRole("option", { name: "Bank" }));
    expect(method()).toHaveTextContent("Bank transfer");
    await user.click(within(dialog).getByRole("combobox", { name: "Finance account" }));
    await user.click(await screen.findByRole("option", { name: "Visa" }));
    expect(method()).toHaveTextContent("Card");
    // a method the person picked is theirs: another account does not change it
    await user.click(method());
    await user.click(await screen.findByRole("option", { name: "Cash" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Finance account" }));
    await user.click(await screen.findByRole("option", { name: "Bank" }));
    expect(method()).toHaveTextContent("Cash");
  });

  it("does not let a payment and its discount go over what is left", async () => {
    const user = userEvent.setup();
    const { api } = open();
    await user.click(await screen.findByRole("button", { name: "Mark paid" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "Fixed" }));
    await user.type(within(dialog).getByLabelText("Discount amount"), "200000");
    const cash = within(dialog).getByLabelText("Amount paid in cash");
    await user.clear(cash);
    await user.type(cash, "900000");
    expect(within(dialog).getByText("The payment and its discount are more than what is left.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Record payment" })).toBeDisabled();
    expect(api.recordPayment).not.toHaveBeenCalled();
  });

  it("shows an error of the server with a reason in the language of the app, and the message of the server when the reason has no text", async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage("vi");
    const recordPayment = vi
      .fn()
      .mockRejectedValueOnce(apiError("payment_exceeds_remaining", "The payment is more than what is left.", "failed_precondition", { remaining_minor: "400000" }))
      .mockRejectedValueOnce(apiError("brand_new_reason", "A message only the server knows.", "teapot"));
    const { api } = open(detail(), { api: fakeApi({ bill: async () => detail(), recordPayment }), lang: "vi" });
    await user.click(await screen.findByRole("button", { name: "Đánh dấu đã trả" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Ghi nhận" }));
    expect(await within(dialog).findByText("Khoản trả cộng giảm giá vượt quá phần còn lại.")).toBeTruthy();
    expect(within(dialog).queryByText("The payment is more than what is left.")).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Ghi nhận" }));
    expect(await within(dialog).findByText("A message only the server knows.")).toBeTruthy();
    expect(api.recordPayment).toHaveBeenCalledTimes(2);
    // a retry is the same request: the same idempotency key
    expect(recordPayment.mock.calls[0]![1]).toBe(recordPayment.mock.calls[1]![1]);
  });

  it("adjusts the amount by a percent discount with a preview, then sends the parameters only", async () => {
    const user = userEvent.setup();
    const { api } = open(detail({ bill: mkBill({ paid: 600_000, remaining: 400_000, status: "partially_paid" }) }));
    await user.click(await screen.findByRole("button", { name: "Adjust amount" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Discount percent"), "10");
    const preview = within(dialog).getByTestId("preview");
    expect(within(preview).getByText("Owed after").nextSibling).toHaveTextContent("₫900,000");
    expect(within(preview).getByText("Remaining after").nextSibling).toHaveTextContent("₫300,000");
    await user.type(within(dialog).getByLabelText("Reason"), "Supplier discount");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(api.adjustBill).toHaveBeenCalledTimes(1));
    expect(api.adjustBill.mock.calls[0]!.slice(0, 1)).toEqual(["b1"]);
    expect(api.adjustBill.mock.calls[0]![1]).toBe("1"); // the version the page read
    expect(api.adjustBill.mock.calls[0]!.slice(3)).toEqual(["Supplier discount", { kind: "discount_percent", percentBp: 1000 }, undefined]);
  });

  it("sets an actual billed amount, and will not go below what is paid", async () => {
    const user = userEvent.setup();
    open(detail({ bill: mkBill({ paid: 600_000, remaining: 400_000 }) }));
    await user.click(await screen.findByRole("button", { name: "Adjust amount" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "Set amount" }));
    await user.type(within(dialog).getByLabelText("New amount owed"), "500000");
    expect(within(dialog).getByText("The amount cannot go below what is already paid or held.")).toBeTruthy();
    await user.type(within(dialog).getByLabelText("Reason"), "x");
    expect(within(dialog).getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  it("changes a bill-level discount (the old one is replaced) and reverses one", async () => {
    const user = userEvent.setup();
    const { api } = open(detail({ bill: mkBill({ amount: 900_000, discount: 100_000 }), adjustments: [adj()] }));
    await user.click(await screen.findByRole("button", { name: "Change Discount (fixed)" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Discount amount")).toHaveValue("100,000");
    const amount = within(dialog).getByLabelText("Discount amount");
    await user.clear(amount);
    await user.type(amount, "150000");
    await user.type(within(dialog).getByLabelText("Reason"), "Bigger discount");
    await user.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(api.adjustBill).toHaveBeenCalled());
    expect(api.adjustBill.mock.calls[0]![4]).toEqual({ kind: "discount_fixed", amount: 150_000 });
    expect(api.adjustBill.mock.calls[0]![5]).toBe("ad1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(await screen.findByRole("button", { name: "Reverse Discount (fixed)" }));
    dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Wrong bill");
    await user.click(within(dialog).getByRole("button", { name: "Reverse" }));
    await waitFor(() => expect(api.reverseAdjustment).toHaveBeenCalledTimes(1));
    expect(api.reverseAdjustment.mock.calls[0]![0]).toBe("ad1");
    expect(api.reverseAdjustment.mock.calls[0]![3]).toBe("Wrong bill");
  });

  it("does not offer a change on a discount that was reversed, on a payment-level one, or on a reversal", async () => {
    open(detail({ adjustments: [adj({ reversed: true }), adj({ id: "ad2", paymentId: "p1" }), adj({ id: "ad3", type: "reversal", reversesId: "ad1", delta: 100_000 })] }));
    await screen.findByTestId("timeline");
    expect(screen.queryByRole("button", { name: /^Reverse / })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Change / })).toBeNull();
  });

  it("voids a payment with a reason", async () => {
    const user = userEvent.setup();
    const { api } = open(detail({ bill: mkBill({ paid: 600_000, remaining: 400_000 }), payments: [mkPayment()] }));
    await user.click(await screen.findByRole("button", { name: "Void the payment of ₫600,000" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Paid twice");
    await user.click(within(dialog).getByRole("button", { name: "Void" }));
    await waitFor(() => expect(api.voidPayment).toHaveBeenCalledTimes(1));
    expect(api.voidPayment.mock.calls[0]![0]).toBe("p1");
    expect(api.voidPayment.mock.calls[0]![2]).toBe("Paid twice");
  });

  it("lists what needs a decision: accept or reject a restored payment, and an operation that needs reconciliation", async () => {
    const user = userEvent.setup();
    const { api } = open(
      detail({
        bill: mkBill({ needsAttention: 2 }),
        payments: [mkPayment({ state: "voided", reviewReason: "over_amount" })],
        operations: [{ id: "o2", billId: "b1", paymentId: "p9", amount: 100_000, discountMinor: 0, status: "RECONCILIATION_REQUIRED", error: "", errorReason: "", financeTransactionId: "", createdBy: "ann", createdAt: "", updatedAt: "" }],
      }),
    );
    const box = await screen.findByTestId("needs-attention");
    expect(within(box).getByText("Finance restored this payment but together with the others it is more than the bill.")).toBeTruthy();
    expect(within(box).getByText("Needs reconciliation")).toBeTruthy();
    await user.click(within(box).getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(api.resolvePayment).toHaveBeenCalledTimes(1));
    expect(api.resolvePayment.mock.calls[0]![0]).toBe("p1");
    expect(api.resolvePayment.mock.calls[0]![2]).toBe("accept");
    await user.click(within(box).getByRole("button", { name: "Reject" }));
    await user.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(api.resolvePayment).toHaveBeenCalledTimes(2));
    expect(api.resolvePayment.mock.calls[1]![2]).toBe("reject");
  });

  it("skips a period after a confirmation, and cancels with a reason; both only while there is no valid payment", async () => {
    const user = userEvent.setup();
    const { api } = open();
    await user.click(await screen.findByRole("button", { name: "Skip" }));
    await user.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(api.skipBill).toHaveBeenCalledTimes(1));
    expect(api.skipBill.mock.calls[0]![0]).toBe("b1");
    expect(api.skipBill.mock.calls[0]![3]).toBe(false);
    await user.click(screen.getByRole("button", { name: "Cancel bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Wrong month");
    await user.click(within(dialog).getByRole("button", { name: "Cancel bill" }));
    await waitFor(() => expect(api.cancelBill).toHaveBeenCalledTimes(1));
    expect(api.cancelBill.mock.calls[0]![3]).toBe("Wrong month");
  });

  it("offers neither skip nor cancel once a payment is valid", async () => {
    open(detail({ bill: mkBill({ paid: 600_000, remaining: 400_000 }), payments: [mkPayment()] }));
    await screen.findByRole("button", { name: "Mark paid" });
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel bill" })).toBeNull();
  });

  it("says collected for a bill to collect, offers undo for a skipped bill and nothing for a cancelled one", async () => {
    const view = open(detail({ bill: mkBill({ direction: "receivable" }) }));
    expect(await screen.findByRole("button", { name: "Mark collected" })).toBeTruthy();
    view.unmount();
    const skipped = open(detail({ bill: mkBill({ lifecycle: "skipped", status: "skipped" }) }));
    expect(await screen.findByRole("button", { name: "Undo skip" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mark paid" })).toBeNull();
    skipped.unmount();
    open(detail({ bill: mkBill({ lifecycle: "cancelled", status: "cancelled", cancelReason: "Wrong month" }) }));
    expect(await screen.findByText("Wrong month")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("is read-only without the permission to write", async () => {
    open(detail({ payments: [mkPayment()], adjustments: [adj()] }), { perms: READ });
    await screen.findByTestId("timeline");
    for (const name of ["Edit", "Mark paid", "Adjust amount", "Skip", "Cancel bill"]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Void/ })).toBeNull();
  });

  it("edits the bill: name, dates and category, never the amount", async () => {
    const user = userEvent.setup();
    const { api } = open();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText("Amount")).toBeNull();
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Electricity Dec");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateBill).toHaveBeenCalledTimes(1));
    expect(api.updateBill.mock.calls[0]![0]).toBe("b1");
    expect(api.updateBill.mock.calls[0]![1]).toBe("1");
    expect(api.updateBill.mock.calls[0]![3]).toMatchObject({ name: "Electricity Dec", financeCategoryId: "c1", dueOn: "2026-12-20" });
  });

  describe("items", () => {
    const items = [
      { id: "i1", name: "Water", unit: 300_000, quantity: 1, amount: 300_000, financeCategoryId: "c2" },
      { id: "i2", name: "Parking", unit: 60_000, quantity: 2, amount: 120_000, financeCategoryId: "c1" },
    ];

    it("lists the items (unit × quantity when above one), says several categories, and edits them while nothing is paid", async () => {
      const user = userEvent.setup();
      const { api } = open(detail({ bill: mkBill({ amount: 420_000, expected: 420_000, items, itemCount: 2 }) }));
      const card = await screen.findByTestId("bill-items");
      expect(within(card).getAllByTestId("bill-item")).toHaveLength(2);
      expect(within(card).getByText(/₫60,000 × 2/)).toBeTruthy();
      expect(within(screen.getByTestId("bill-info")).getByText("Several categories")).toBeTruthy();
      expect(screen.queryByTestId("items-adjusted")).toBeNull();
      await user.click(within(card).getByRole("button", { name: "Edit items" }));
      const dialog = await screen.findByRole("dialog");
      await user.click(within(dialog).getAllByRole("button", { name: /Water/ })[0]!);
      const water = within(dialog).getByLabelText("Unit price of item 1");
      await user.clear(water);
      await user.type(water, "350000");
      expect(within(dialog).getByTestId("items-total")).toHaveTextContent("₫470,000");
      await user.click(within(dialog).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.updateBillItems).toHaveBeenCalledTimes(1));
      const [id, version, , sent] = api.updateBillItems.mock.calls[0]!;
      expect([id, version]).toEqual(["b1", "1"]);
      expect(sent).toEqual([
        { name: "Water", unit: 350_000, quantity: 1, financeCategoryId: "c2" },
        { name: "Parking", unit: 60_000, quantity: 2, financeCategoryId: "c1" },
      ]);
    });

    it("hides the edit once a payment exists, and shows the adjustment when the amount is not the items", async () => {
      open(detail({ bill: mkBill({ amount: 400_000, items, itemCount: 2, paid: 100_000, remaining: 300_000 }), payments: [mkPayment({ amount: 100_000 })] }));
      const card = await screen.findByTestId("bill-items");
      expect(within(card).queryByRole("button", { name: "Edit items" })).toBeNull();
      expect(within(card).getByTestId("items-adjusted")).toBeTruthy();
    });

    it("hides the edit without the permission to write", async () => {
      open(detail({ bill: mkBill({ amount: 420_000, items, itemCount: 2 }) }), { perms: READ });
      const card = await screen.findByTestId("bill-items");
      expect(within(card).queryByRole("button", { name: "Edit items" })).toBeNull();
    });
  });
});
