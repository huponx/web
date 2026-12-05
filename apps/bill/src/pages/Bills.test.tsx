import { thisMonth } from "@huponx/ui-kit";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi, mkBill, READ, renderPage } from "../test-utils";
import { Bills } from "./Bills";

const list = (items = [mkBill(), mkBill({ id: "b2", name: "Rent", status: "overdue", amount: 5_000_000, remaining: 5_000_000, financeCategoryId: "c2" })]) => fakeApi({ bills: async () => ({ items, next: "" }) });
const last = (api: ReturnType<typeof fakeApi>) => api.bills.mock.calls.at(-1)![0] as Record<string, unknown>;

describe("bills", () => {
  it("lists the bills with their status, and the six tabs", async () => {
    renderPage(<Bills />, { url: "bills", api: list() });
    const rows = await screen.findAllByTestId("bill-line");
    expect(rows).toHaveLength(2);
    expect(within(rows[1]!).getByText("Rent")).toBeTruthy();
    expect(within(rows[1]!).getByTestId("status-badge")).toHaveAttribute("data-status", "overdue");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["All", "Upcoming", "Due today", "Overdue", "Paid", "Unpaid"]);
  });

  it("groups the rows by due day with a heading each, and shows one plain list when sorted by amount", async () => {
    const user = userEvent.setup();
    const items = [mkBill({ id: "x1", name: "Water", dueOn: "2026-12-20" }), mkBill({ id: "x2", name: "Gas", dueOn: "2026-12-20" }), mkBill({ id: "x3", name: "Rent", dueOn: "2027-01-05" })];
    renderPage(<Bills />, { url: "bills", api: list(items) });
    await screen.findAllByTestId("bill-line");
    const days = screen.getAllByRole("heading", { level: 3 });
    expect(days).toHaveLength(2);
    expect(days[0]).toHaveTextContent(/Sunday, December 20/);
    expect(days[1]).toHaveTextContent(/Tuesday, January 5, 2027/);
    // the day is the heading: the rows do not repeat the due date
    expect(within(screen.getAllByTestId("bill-line")[0]!).queryByText(/Due /)).toBeNull();
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(screen.getByRole("combobox", { name: "Sort by" }));
    await user.click(await screen.findByRole("option", { name: "Amount" }));
    await waitFor(() => expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0));
  });

  it("puts a divider between the unpaid bills and the done ones, and none when there is only one kind or by amount", async () => {
    const user = userEvent.setup();
    const items = [mkBill({ id: "u1", name: "Water", status: "overdue" }), mkBill({ id: "u2", name: "Gas", status: "upcoming" }), mkBill({ id: "d1", name: "Rent", status: "settled" }), mkBill({ id: "d2", name: "Net", status: "cancelled" })];
    renderPage(<Bills />, { url: "bills", api: list(items) });
    await screen.findAllByTestId("bill-line");
    const parts = screen.getAllByRole("heading", { level: 2 });
    expect(parts.map((h) => h.textContent)).toEqual(["Not paid yet", "Done, by payment date"]);
    expect(within(screen.getByTestId("bill-part-open")).getAllByTestId("bill-line")).toHaveLength(2);
    expect(within(screen.getByTestId("bill-part-done")).getAllByTestId("bill-line")).toHaveLength(2);
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(screen.getByRole("combobox", { name: "Sort by" }));
    await user.click(await screen.findByRole("option", { name: "Amount" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0));
  });

  it("groups the done bills by the day they were paid, and the unpaid ones by due day", async () => {
    const items = [
      mkBill({ id: "u1", name: "Water", status: "overdue", dueOn: "2026-06-05" }),
      mkBill({ id: "d1", name: "Rent", status: "settled", dueOn: "2026-10-11", lastPaidOn: "2026-11-02" }),
      mkBill({ id: "d2", name: "Net", status: "settled", dueOn: "2026-09-11", lastPaidOn: "2026-11-02" }),
      mkBill({ id: "d3", name: "Gas", status: "cancelled", dueOn: "2026-08-11" }),
    ];
    renderPage(<Bills />, { url: "bills", api: list(items) });
    await screen.findAllByTestId("bill-line");
    const open = within(screen.getByTestId("bill-part-open")).getAllByRole("heading", { level: 3 });
    expect(open).toHaveLength(1);
    expect(open[0]).toHaveTextContent(/June 5/);
    const done = within(screen.getByTestId("bill-part-done")).getAllByRole("heading", { level: 3 });
    // the two bills paid on the same day share a heading even though their due days differ; the cancelled one keeps its due day
    expect(done).toHaveLength(2);
    expect(done[0]).toHaveTextContent(/November 2/);
    expect(done[1]).toHaveTextContent(/August 11/);
    // the day is the payment day, so the line still says when the bill was due
    expect(within(within(screen.getByTestId("bill-part-done")).getAllByTestId("bill-line")[0]!).getByText(/Due /)).toBeTruthy();
  });

  it("shows no divider when every bill is unpaid", async () => {
    renderPage(<Bills />, { url: "bills", api: list([mkBill({ id: "u1" }), mkBill({ id: "u2", status: "overdue" })]) });
    await screen.findAllByTestId("bill-line");
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  });

  it("says where an imported bill came from, and nothing on the others", async () => {
    const items = [
      mkBill({ id: "i1", name: "EVN 11/2026", source: "integration", sourceLabel: "EVN (electricity)" }),
      mkBill({ id: "i2", name: "Old import", source: "integration", sourceLabel: "" }),
      mkBill({ id: "m1", name: "Rent", source: "manual" }),
    ];
    renderPage(<Bills />, { url: "bills", api: list(items) });
    const rows = await screen.findAllByTestId("bill-line");
    expect(within(rows[0]!).getByTestId("source-badge")).toHaveTextContent("From EVN (electricity)");
    expect(within(rows[1]!).getByTestId("source-badge")).toHaveTextContent("From a linked account");
    expect(within(rows[2]!).queryByTestId("source-badge")).toBeNull();
  });

  it("asks for the tab chosen", async () => {
    const api = list();
    renderPage(<Bills />, { url: "bills", api });
    await screen.findAllByTestId("bill-line");
    await userEvent.setup().click(screen.getByRole("tab", { name: "Overdue" }));
    await waitFor(() => expect(last(api)).toMatchObject({ tab: "overdue" }));
    await userEvent.setup().click(screen.getByRole("tab", { name: "Paid" }));
    await waitFor(() => expect(last(api)).toMatchObject({ tab: "paid" }));
  });

  it("searches after the typing stops, filters by a Finance category, a month, and sorts by amount", async () => {
    const api = list();
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills", api });
    await screen.findAllByTestId("bill-line");
    // the search stays on the page; the other filters and the sort are in the sheet of the filter button
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "rent");
    await waitFor(() => expect(last(api)).toMatchObject({ query: "rent" }));
    await user.click(screen.getByTestId("toggle-filters"));
    // the categories are those of Finance, in the language of the app
    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(await screen.findByRole("option", { name: "Rent" }));
    await waitFor(() => expect(last(api)).toMatchObject({ financeCategoryId: "c2" }));
    // the month is a box that opens the months of a year
    await user.click(screen.getByRole("button", { name: "Month" }));
    await user.click(await screen.findByRole("button", { name: "This month" }));
    await waitFor(() => expect(last(api)).toMatchObject({ month: thisMonth() }));
    await user.click(screen.getByRole("combobox", { name: "Sort by" }));
    await user.click(await screen.findByRole("option", { name: "Amount" }));
    await user.click(screen.getByRole("radio", { name: "Descending" }));
    await waitFor(() => expect(last(api)).toMatchObject({ sort: "amount", descending: true }));
  });

  it("clears every filter at once", async () => {
    const api = list();
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills", api });
    await screen.findAllByTestId("bill-line");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "rent");
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(await screen.findByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(last(api)).toMatchObject({ query: "" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
  });

  it("filters by member in a family, and not in a personal workspace", async () => {
    const api = list();
    const user = userEvent.setup();
    const family = renderPage(<Bills />, { url: "bills", api, family: true });
    await screen.findAllByTestId("bill-line");
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(screen.getByRole("combobox", { name: "Member" }));
    await user.click(await screen.findByRole("option", { name: "Bob" }));
    await waitFor(() => expect(last(api)).toMatchObject({ memberId: "bob" }));
    family.unmount();
    renderPage(<Bills />, { url: "bills", api: list() });
    await screen.findAllByTestId("bill-line");
    await user.click(screen.getByTestId("toggle-filters"));
    expect(await screen.findByRole("combobox", { name: "Category" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Member" })).toBeNull();
  });

  it("shows only the periods of a recurring bill when it comes from there", async () => {
    const api = list();
    renderPage(<Bills />, { url: "bills?template=tp1", api });
    await screen.findAllByTestId("bill-line");
    expect(last(api)).toMatchObject({ templateId: "tp1" });
  });

  it("says so when nothing matches, and when there is nothing at all", async () => {
    const api = fakeApi();
    renderPage(<Bills />, { url: "bills", api });
    expect(await screen.findByText("No bills yet.")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("tab", { name: "Overdue" }));
    expect(await screen.findByText("No bill matches.")).toBeTruthy();
  });

  it("creates a bill to pay: the category is an expense one, not a protected one, and the amount goes as minor units", async () => {
    const user = userEvent.setup();
    const api = list();
    renderPage(<Bills />, { url: "bills", api });
    await user.click(await screen.findByRole("button", { name: "New bill" }));
    const dialog = await screen.findByRole("dialog");
    const chips = within(within(dialog).getByRole("group", { name: "Category" }))
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(chips).toEqual(["Electricity", "Rent"]);
    await user.type(within(dialog).getByLabelText("Name"), "Water");
    await user.click(within(dialog).getByRole("button", { name: "Rent" }));
    await user.type(within(dialog).getByLabelText("Amount"), "350000");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(api.createBill).toHaveBeenCalledTimes(1));
    expect(api.createBill.mock.calls[0]![1]).toMatchObject({ direction: "payable", name: "Water", financeCategoryId: "c2", amount: 350_000, currency: "VND", visibility: "shared" });
  });

  it("creates a bill from items: the amount is their total and each item carries its unit, quantity and category", async () => {
    const user = userEvent.setup();
    const api = list();
    renderPage(<Bills />, { url: "bills", api });
    await user.click(await screen.findByRole("button", { name: "New bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Condo fee");
    await user.click(within(dialog).getByRole("button", { name: "Add item" }));
    await user.type(within(dialog).getByLabelText("Name of item 1"), "Parking");
    await user.type(within(dialog).getByLabelText("Unit price of item 1"), "60000");
    const qty = within(dialog).getByLabelText("Quantity of item 1");
    await user.clear(qty);
    await user.type(qty, "2");
    expect(within(dialog).getByTestId("items-total")).toHaveTextContent("₫120,000");
    // the amount field gives way to the total
    expect(within(dialog).queryByLabelText("Amount")).toBeNull();
    expect(within(dialog).getByTestId("amount-total")).toHaveTextContent("₫120,000");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(api.createBill).toHaveBeenCalledTimes(1));
    expect(api.createBill.mock.calls[0]![1]).toMatchObject({ amount: 120_000, items: [{ name: "Parking", unit: 60_000, quantity: 2, financeCategoryId: "" }] });
  });

  it("offers income categories for a bill to collect", async () => {
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills", api: list() });
    await user.click(await screen.findByRole("button", { name: "New bill" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: "To collect" }));
    expect(
      within(within(dialog).getByRole("group", { name: "Category" }))
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Salary"]);
  });

  it("hides the creation without the permission to write", async () => {
    renderPage(<Bills />, { url: "bills", api: list(), perms: READ });
    await screen.findAllByTestId("bill-line");
    expect(screen.queryByRole("button", { name: "New bill" })).toBeNull();
  });

  it("on a phone writes the filters that are on as chips above the list, and one tap on a chip turns it off", async () => {
    const api = list();
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills", api, family: true });
    await screen.findAllByTestId("bill-line");
    expect(screen.queryByTestId("active-filters")).toBeNull();
    await user.click(screen.getByTestId("toggle-filters"));
    await user.click(screen.getByRole("combobox", { name: "Member" }));
    await user.click(await screen.findByRole("option", { name: "Bob" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    const chips = await screen.findByTestId("active-filters");
    expect(within(chips).getByText("Bob")).toBeTruthy();
    expect(screen.getByTestId("toggle-filters")).toHaveTextContent("1");
    await user.click(within(chips).getByRole("button", { name: "Remove the filter: Member" }));
    await waitFor(() => expect(last(api)).toMatchObject({ memberId: "" }));
    expect(screen.queryByTestId("active-filters")).toBeNull();
  });

  it("shows the recurring bill of the link as a chip, with its name, and one tap shows every bill again", async () => {
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills?template=t1", api: list() });
    await screen.findAllByTestId("bill-line");
    const chips = await screen.findByTestId("active-filters");
    expect(await within(chips).findByText(/Periods of "/)).toBeTruthy();
    await user.click(within(chips).getByRole("button", { name: "Show all bills" }));
    await waitFor(() => expect(screen.queryByTestId("active-filters")).toBeNull());
  });
});

describe("bills on a wide screen", () => {
  const wideMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({ ...wideMedia(query), matches: /min-width/.test(query) })) as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = wideMedia;
  });

  it("keeps every filter in sight in one row, with the sort next to the tabs", async () => {
    const api = list();
    const user = userEvent.setup();
    renderPage(<Bills />, { url: "bills", api, family: true });
    await screen.findAllByTestId("bill-line");
    expect(screen.queryByTestId("toggle-filters")).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Search" })).toBeTruthy();
    for (const name of ["Kind", "Category", "Member", "Month", "Sort by"]) expect(screen.getByRole(name === "Month" ? "button" : "combobox", { name })).toBeTruthy();
    // the month opens a grid and is chosen from it
    await user.click(screen.getByRole("button", { name: "Month" }));
    await user.click(await screen.findByRole("button", { name: "This month" }));
    await waitFor(() => expect(last(api)).toMatchObject({ month: thisMonth() }));
    // the box stays where it was, and "Clear filters" shows under the row
    const clear = await screen.findByRole("button", { name: "Clear filters" });
    await user.click(clear);
    await waitFor(() => expect(last(api)).toMatchObject({ month: "" }));
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });
});
