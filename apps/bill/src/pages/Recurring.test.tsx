import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../i18n";
import { apiError, fakeApi, mkTemplate, READ, renderPage } from "../test-utils";
import { Recurring } from "./Recurring";

const templates = () => [
  mkTemplate(),
  mkTemplate({ id: "tp2", name: "Gym", status: "paused", amount: 500_000, recurrence: { unit: "week", every: 2, dayOfWeek: 5, dayOfMonth: 0, month: 0, anchorOn: "2026-12-04" } }),
  mkTemplate({ id: "tp3", name: "Old plan", status: "ended" }),
];

describe("recurring", () => {
  it("lists the templates, the active first, with the rule in words and the default discount", async () => {
    renderPage(<Recurring />, { url: "recurring", api: fakeApi({ templates: async () => [...templates().reverse(), mkTemplate({ id: "tp4", name: "Water", defaultDiscount: { kind: "percent", value: 250 } })] }) });
    const user = userEvent.setup();
    let cards = await screen.findAllByTestId("template-card");
    // the ended ones are hidden until asked for
    expect(cards.map((c) => c.getAttribute("data-status"))).toEqual(["active", "active", "paused"]);
    await user.click(screen.getByRole("switch", { name: "Show ended (1)" }));
    cards = await screen.findAllByTestId("template-card");
    expect(cards.map((c) => c.getAttribute("data-status"))).toEqual(["active", "active", "paused", "ended"]);
    expect(within(cards[0]!).getByText("Monthly on day 15")).toBeTruthy();
    expect(within(cards[1]!).getByText("Default discount 2.5%")).toBeTruthy();
    expect(within(cards[2]!).getByText("Every 2 weeks on Friday")).toBeTruthy();
  });

  it("shows how many items a template has and creates one from items", async () => {
    const user = userEvent.setup();
    const item = { id: "i1", name: "Water", unit: 300_000, quantity: 1, amount: 300_000, financeCategoryId: "" };
    const api = fakeApi({ templates: async () => [mkTemplate({ items: [item, { ...item, id: "i2", name: "Parking", unit: 60_000, quantity: 2, amount: 120_000 }] })] });
    renderPage(<Recurring />, { url: "recurring", api });
    expect(await screen.findByText("2 items")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "New recurring bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Condo fee");
    await user.click(within(dialog).getByRole("button", { name: "Add item" }));
    await user.type(within(dialog).getByLabelText("Name of item 1"), "Parking");
    await user.type(within(dialog).getByLabelText("Unit price of item 1"), "60000");
    const qty = within(dialog).getByLabelText("Quantity of item 1");
    await user.clear(qty);
    await user.type(qty, "2");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalledTimes(1));
    expect(api.createTemplate.mock.calls[0]![1]).toMatchObject({ amount: 120_000, items: [{ name: "Parking", unit: 60_000, quantity: 2 }] });
  });

  it("pauses, resumes and ends with the version it read", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ templates: async () => templates() });
    renderPage(<Recurring />, { url: "recurring", api });
    await user.click(await screen.findByRole("button", { name: "Pause Internet" }));
    await waitFor(() => expect(api.pauseTemplate).toHaveBeenCalledWith("tp1", "1", expect.any(String)));
    await user.click(screen.getByRole("button", { name: "Resume Gym" }));
    await waitFor(() => expect(api.resumeTemplate).toHaveBeenCalledWith("tp2", "1", expect.any(String)));
    await user.click(screen.getByRole("button", { name: "End Internet" }));
    await user.click(await screen.findByTestId("confirm-ok"));
    await waitFor(() => expect(api.endTemplate).toHaveBeenCalledWith("tp1", "1", expect.any(String)));
    // an ended template has no more actions (it shows once the switch asks for it)
    await user.click(screen.getByRole("switch", { name: /^Show ended/ }));
    const ended = screen.getAllByTestId("template-card").find((c) => c.getAttribute("data-status") === "ended")!;
    expect(within(ended).queryByRole("button")).toBeNull();
  });

  it("creates a quarterly template with a default discount", async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderPage(<Recurring />, { url: "recurring", api });
    await user.click(await screen.findByRole("button", { name: "New recurring bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Insurance");
    await user.type(within(dialog).getByLabelText("Amount of each period"), "1200000");
    await user.click(within(dialog).getByRole("radio", { name: "Percent" }));
    await user.type(within(dialog).getByLabelText("Discount percent"), "3");
    await user.click(within(dialog).getByRole("combobox", { name: "Repeats" }));
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Daily", "Weekly", "Monthly", "Quarterly", "Yearly", "Custom"]);
    await user.click(screen.getByRole("option", { name: "Quarterly" }));
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalledTimes(1));
    const body = api.createTemplate.mock.calls[0]![1];
    expect(body).toMatchObject({ direction: "payable", name: "Insurance", amount: 1_200_000, currency: "VND", defaultDiscount: { kind: "percent", value: 300 }, recurrence: { unit: "month", every: 3 } });
  });

  it("creates a custom rule: every N weeks on a weekday", async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderPage(<Recurring />, { url: "recurring", api });
    await user.click(await screen.findByRole("button", { name: "New recurring bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Cleaner");
    await user.type(within(dialog).getByLabelText("Amount of each period"), "300000");
    await user.click(within(dialog).getByRole("combobox", { name: "Repeats" }));
    await user.click(await screen.findByRole("option", { name: "Custom" }));
    await user.clear(within(dialog).getByLabelText("Every"));
    await user.type(within(dialog).getByLabelText("Every"), "2");
    await user.click(within(dialog).getByRole("combobox", { name: "Unit" }));
    await user.click(await screen.findByRole("option", { name: "weeks" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Day of the week" }));
    await user.click(await screen.findByRole("option", { name: "Friday" }));
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalled());
    expect(api.createTemplate.mock.calls[0]![1].recurrence).toEqual({ unit: "week", every: 2, dayOfWeek: 5, dayOfMonth: 0, month: 0 });
  });

  it("refuses a step that is out of range", async () => {
    const user = userEvent.setup();
    renderPage(<Recurring />, { url: "recurring" });
    await user.click(await screen.findByRole("button", { name: "New recurring bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Visa");
    await user.type(within(dialog).getByLabelText("Amount of each period"), "10");
    await user.click(within(dialog).getByRole("combobox", { name: "Repeats" }));
    await user.click(await screen.findByRole("option", { name: "Custom" }));
    await user.click(within(dialog).getByRole("combobox", { name: "Unit" }));
    await user.click(await screen.findByRole("option", { name: "years" }));
    const every = within(dialog).getByLabelText("Every");
    await user.clear(every);
    await user.type(every, "11");
    expect(within(dialog).getByText("A whole number from 1 to 10.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Create" })).toBeDisabled();
  });

  it("previews the open periods before applying a new amount to them, with the ones that stay as they are", async () => {
    const user = userEvent.setup();
    const updateTemplate = vi.fn(async (_id: string, _v: string, _k: string, patch: { preview: boolean }) => ({
      template: mkTemplate({ amount: 300_000 }),
      reprice: patch.preview
        ? [
            { billId: "b1", periodOn: "2027-01-15", applied: true, skippedReason: "" as const, oldAmount: 250_000, newAmount: 300_000 },
            { billId: "b2", periodOn: "2026-12-15", applied: false, skippedReason: "has_payment" as const, oldAmount: 250_000, newAmount: 300_000 },
            { billId: "b3", periodOn: "2026-11-15", applied: false, skippedReason: "adjusted_by_hand" as const, oldAmount: 250_000, newAmount: 300_000 },
          ]
        : [],
      cancelledFuture: 0,
    }));
    const api = fakeApi({ templates: async () => [mkTemplate()], updateTemplate });
    renderPage(<Recurring />, { url: "recurring", api });
    await user.click(await screen.findByRole("button", { name: "Edit Internet" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Changes apply to the periods made from now on.")).toBeTruthy();
    const amount = within(dialog).getByLabelText("Amount of each period");
    await user.clear(amount);
    await user.type(amount, "300000");
    await user.click(within(dialog).getByRole("checkbox", { name: "Apply to the open periods that are not paid" }));
    const preview = await within(dialog).findByTestId("reprice-preview", {}, { timeout: 3000 });
    expect(within(preview).getByText("1 periods will change")).toBeTruthy();
    expect(within(preview).getByText("2 periods stay as they are")).toBeTruthy();
    expect(within(preview).getByText("has a payment")).toBeTruthy();
    expect(within(preview).getByText("adjusted by hand")).toBeTruthy();
    expect(updateTemplate.mock.calls.every((c) => c[3].preview)).toBe(true);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(updateTemplate.mock.calls.some((c) => !c[3].preview)).toBe(true));
    const saved = updateTemplate.mock.calls.find((c) => !c[3].preview)!;
    expect(saved.slice(0, 2)).toEqual(["tp1", "1"]);
    expect(saved[3]).toMatchObject({ amount: 300_000, repriceOpenInstances: true, regenerateFuture: false, preview: false, recurrence: undefined });
  });

  it("offers to make the future periods again only when the rule changed, and then sends the new rule", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ templates: async () => [mkTemplate()] });
    renderPage(<Recurring />, { url: "recurring", api });
    await user.click(await screen.findByRole("button", { name: "Edit Internet" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("checkbox", { name: "Make the future periods again" })).toBeNull();
    await user.click(within(dialog).getByRole("combobox", { name: "Day of the month" }));
    await user.click(await screen.findByRole("option", { name: "20" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "Make the future periods again" }));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateTemplate.mock.calls.some((c) => !c[3].preview)).toBe(true));
    const saved = api.updateTemplate.mock.calls.find((c) => !c[3].preview)!;
    expect(saved[3]).toMatchObject({ recurrence: { unit: "month", every: 1, dayOfMonth: 20, dayOfWeek: 0, month: 0 }, regenerateFuture: true });
  });

  it("shows the error of a refused change in the language of the app", async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage("vi");
    const api = fakeApi({ templates: async () => [mkTemplate()], pauseTemplate: async () => Promise.reject(apiError("template_ended", "The template ended.")) });
    renderPage(<Recurring />, { url: "recurring", api, lang: "vi" });
    await user.click(await screen.findByRole("button", { name: "Tạm dừng Internet" }));
    expect(await screen.findByText("Hóa đơn định kỳ này đã kết thúc.")).toBeTruthy();
  });

  it("cannot be changed without the permission", async () => {
    renderPage(<Recurring />, { url: "recurring", api: fakeApi({ templates: async () => templates() }), perms: READ });
    await screen.findAllByTestId("template-card");
    expect(screen.queryByRole("button", { name: "New recurring bill" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Pause|^Edit|^End/ })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Periods" }).length).toBe(2);
  });
});
