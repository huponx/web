import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi, renderPage, series, usageRec } from "../test-utils";
import { Months } from "./Months";

const data = () => [
  ...series("2026-10-01", "2026-10-31", 9),
  ...series("2026-11-01", "2026-11-30", 10, { average: 9.5 }),
  usageRec("2026-12-01", 6, { average: 7 }),
  usageRec("2026-12-02", 6),
  usageRec("2026-12-05", 12),
  ...series("2026-12-06", "2026-12-09", 6),
];

describe("months", () => {
  it("draws a bar per month for the last 12", async () => {
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    const chart = await screen.findByRole("group", { name: "Consumption per month over the last 12 months" });
    expect(within(chart).getAllByRole("button")).toHaveLength(12);
    expect(within(chart).getByRole("button", { name: "November 2026: 300 kWh, EVN average 9.5 kWh a day" })).toBeTruthy();
    expect(within(chart).getByRole("button", { name: "December 2026: 48 kWh, EVN average 7 kWh a day" })).toBeTruthy();
    expect(within(chart).getByRole("button", { name: "January 2026: no reading" })).toBeTruthy();
  });

  it("draws the days of the month with the average of EVN over them, and says it in the title of each day", async () => {
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    const chart = await screen.findByRole("group", { name: "Consumption per day in December 2026 with the average of EVN" });
    // one bar per day up to today (the 1st to the 10th)
    expect(within(chart).getAllByRole("button")).toHaveLength(10);
    expect(within(chart).getByRole("button", { name: "Dec 1: 6 kWh, EVN average 7 kWh" })).toBeTruthy();
    expect(within(chart).getByRole("button", { name: "Dec 2: 6 kWh" })).toBeTruthy(); // a day without an average says kWh only
    expect(within(chart).getByRole("button", { name: "Dec 3: no reading" })).toBeTruthy();
    // December has one day with an average: a point and the legend, no line yet
    const days = within(chart.closest("figure")!);
    expect(days.queryByTestId("bar-line")).toBeNull();
    const legend = days.getByTestId("bar-legend");
    expect(legend).toHaveTextContent("kWh of the day");
    expect(legend).toHaveTextContent("EVN average");
    // the days that carry the days before them are amber, and the legend says what amber is
    expect(legend).toHaveTextContent("Includes the days before");
    expect(legend).toHaveTextContent("No reading");
    // November has one for every day: the average of EVN is a line over the bars
    await userEvent.setup().click(screen.getByRole("button", { name: "November 2026: 300 kWh, EVN average 9.5 kWh a day" }));
    await waitFor(() => expect(within(screen.getByRole("group", { name: "Consumption per day in November 2026 with the average of EVN" }).closest("figure")!).getByTestId("bar-line")).toBeTruthy());
  });

  it("draws the average per day of EVN as a line over the months, on its own scale with its axis on the right", async () => {
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    const chart = await screen.findByRole("group", { name: "Consumption per month over the last 12 months" });
    const months = within(chart.closest("figure")!);
    // November (9.5 a day) and December (7 a day) have an average: a line joins them, the other months have none
    expect(months.getByTestId("bar-line")).toBeTruthy();
    const axis = months.getByTestId("bar-y2-axis");
    expect([...axis.children].map((c) => c.textContent).at(-1)).toBe("0");
    expect(Number([...axis.children][0]!.textContent)).toBeGreaterThanOrEqual(9.5); // the scale holds the highest average
    expect(months.getByTestId("bar-legend")).toHaveTextContent("EVN average per day (right axis)");
    // the bars keep the scale of the totals on the left
    expect(Number([...months.getByTestId("bar-y-axis").children][0]!.textContent)).toBeGreaterThanOrEqual(300);
  });

  it("draws no line and names no average for a month EVN gave none for", async () => {
    const user = userEvent.setup();
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    await user.click(await screen.findByRole("button", { name: /^October 2026: 279 kWh$/ }));
    expect(await screen.findByRole("heading", { name: "Days of October 2026" })).toBeTruthy();
    const daysChart = screen.getByRole("group", { name: "Consumption per day in October 2026 with the average of EVN" }).closest("figure")!;
    expect(within(daysChart).queryByTestId("bar-line")).toBeNull();
    expect(within(daysChart).getByTestId("bar-legend")).not.toHaveTextContent("EVN average");
  });

  it("lists the days of the current month up to today, with the EVN average and the gaps", async () => {
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    expect(await screen.findByRole("heading", { name: "Days of December 2026" })).toBeTruthy();
    expect(screen.getByTestId("month-total")).toHaveTextContent("Total 48 kWh (7 days with a reading)");
    const first = screen.getByTestId("day-2026-12-01");
    expect(first).toHaveTextContent("6");
    expect(first).toHaveTextContent("7");
    // the 3rd and 4th have no reading, the 5th carries them
    expect(screen.getByTestId("day-2026-12-03")).toHaveTextContent("No reading");
    expect(screen.getByTestId("day-2026-12-04")).toHaveTextContent("No reading");
    expect(screen.getByTestId("day-2026-12-05")).toHaveTextContent("includes the days before");
    expect(screen.getByTestId("catch-up-note")).toBeTruthy();
    // the 10th is today: nothing yet and not a gap
    expect(screen.getByTestId("day-2026-12-10")).not.toHaveTextContent("No reading");
    expect(screen.queryByTestId("day-2026-12-11")).toBeNull();
  });

  it("shows the days of the month picked in the chart", async () => {
    const user = userEvent.setup();
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    await user.click(await screen.findByRole("button", { name: "November 2026: 300 kWh, EVN average 9.5 kWh a day" }));
    expect(await screen.findByRole("heading", { name: "Days of November 2026" })).toBeTruthy();
    expect(screen.getByTestId("month-total")).toHaveTextContent("Total 300 kWh (30 days with a reading)");
    expect(screen.getByTestId("day-2026-11-30")).toHaveTextContent("9.5");
    expect(screen.queryByTestId("catch-up-note")).toBeNull();
  });

  it("says so when the month has no reading", async () => {
    const user = userEvent.setup();
    renderPage(<Months />, { url: "months", api: fakeApi(data()) });
    await user.click(await screen.findByRole("button", { name: "January 2026: no reading" }));
    expect(screen.getByTestId("month-total")).toHaveTextContent("No readings this month.");
  });

  it("links to the accounts when there is none", async () => {
    renderPage(<Months />, { url: "months", api: fakeApi([], { connections: async () => [] }) });
    expect(await screen.findByRole("link", { name: "Go to Accounts" })).toBeTruthy();
  });
});
