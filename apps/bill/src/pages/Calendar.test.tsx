import { thisMonth } from "@huponx/ui-kit";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi, mkBill, renderPage } from "../test-utils";
import { CalendarPage } from "./Calendar";

const m = thisMonth();
const day = (d: number) => `${m}-${String(d).padStart(2, "0")}`;

describe("calendar", () => {
  it("colours a day by the worst bill due on it: red overdue, orange due, green paid, grey skipped", async () => {
    const bills = [
      mkBill({ id: "a", name: "Overdue one", dueOn: day(3), status: "overdue" }),
      mkBill({ id: "b", name: "Paid one", dueOn: day(3), status: "settled" }),
      mkBill({ id: "c", name: "Upcoming one", dueOn: day(10), status: "upcoming" }),
      mkBill({ id: "d", name: "Due today one", dueOn: day(11), status: "due_today" }),
      mkBill({ id: "e", name: "Paid alone", dueOn: day(12), status: "settled" }),
      mkBill({ id: "f", name: "Skipped one", dueOn: day(13), status: "skipped", lifecycle: "skipped" }),
    ];
    const api = fakeApi({ bills: async () => ({ items: bills, next: "" }) });
    renderPage(<CalendarPage />, { url: "calendar", api });
    expect(await screen.findByTestId(`count-${day(3)}`)).toHaveAttribute("data-tone", "danger");
    expect(screen.getByTestId(`count-${day(3)}`)).toHaveTextContent("2");
    expect(screen.getByTestId(`count-${day(10)}`)).toHaveAttribute("data-tone", "warning");
    expect(screen.getByTestId(`count-${day(11)}`)).toHaveAttribute("data-tone", "warning");
    expect(screen.getByTestId(`count-${day(12)}`)).toHaveAttribute("data-tone", "success");
    expect(screen.getByTestId(`count-${day(13)}`)).toHaveAttribute("data-tone", "neutral");
    expect(api.bills.mock.calls[0]![0]).toMatchObject({ month: m });
  });

  it("lists the bills of a day when it is chosen, and as an agenda", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ bills: async () => ({ items: [mkBill({ id: "a", name: "Overdue one", dueOn: day(3), status: "overdue" }), mkBill({ id: "c", name: "Upcoming one", dueOn: day(10) })], next: "" }) });
    renderPage(<CalendarPage />, { url: "calendar", api });
    await screen.findByTestId(`count-${day(3)}`);
    await user.click(screen.getByRole("button", { name: /^3, 1 bills|3.*1 bills/ }));
    const panel = await screen.findByRole("region", { name: `Bills of ${day(3)}` });
    expect(within(panel).getByText("Overdue one")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Agenda" }));
    expect(await screen.findByTestId(`agenda-${day(10)}`)).toBeTruthy();
    expect(screen.getByText("Upcoming one")).toBeTruthy();
  });

  it("reads the next month when the month changes, and reads every page of the month", async () => {
    const user = userEvent.setup();
    const bills = vi.fn(async (_f: unknown, token: string) => (token ? { items: [mkBill({ id: "z", name: "Second page", dueOn: day(20) })], next: "" } : { items: [mkBill({ dueOn: day(5) })], next: "t2" }));
    const api = fakeApi({ bills });
    renderPage(<CalendarPage />, { url: "calendar", api });
    expect(await screen.findByTestId(`count-${day(20)}`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(bills.mock.calls.some((c) => (c[0] as { month: string }).month !== m)).toBe(true));
  });
});
