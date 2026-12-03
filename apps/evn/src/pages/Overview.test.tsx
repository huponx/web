import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../i18n";
import { fakeApi, mkConnection, renderPage, series, usageRec } from "../test-utils";
import { Overview } from "./Overview";

// today is 2026-12-10; the last reading is of the 9th; the 4th has none and the 5th carries it
const data = () => [...series("2026-11-01", "2026-11-30", 10), ...series("2026-12-01", "2026-12-03", 6), usageRec("2026-12-05", 12), ...series("2026-12-06", "2026-12-09", 6)];

const stat = (label: string) => within(screen.getByText(label).parentElement as HTMLElement);

describe("overview", () => {
  it("shows a loading state, then the figures of today, yesterday and the month", async () => {
    renderPage(<Overview />, { url: "overview", api: fakeApi(data()) });
    expect(await screen.findByRole("status")).toBeTruthy();
    await screen.findByText("This month so far");
    // today has no reading yet (EVN is a day late)
    expect(stat("Today").getByText("No reading")).toBeTruthy();
    expect(stat("Yesterday").getByText("6 kWh")).toBeTruthy();
    // 3 x 6 + 12 + 4 x 6
    expect(stat("This month so far").getByText("54 kWh")).toBeTruthy();
    // last month up to the 9th: 9 x 10
    expect(stat("Last month, same period").getByText("90 kWh")).toBeTruthy();
    // 54 over the 9 days that have a reading
    expect(stat("Average per day this month").getByText("6 kWh")).toBeTruthy();
  });

  it("asks the service for the daily usage of the last 12 months", async () => {
    const api = fakeApi(data());
    renderPage(<Overview />, { url: "overview", api });
    await screen.findByText("This month so far");
    expect(api.records).toHaveBeenCalledWith("w1", "c1", expect.objectContaining({ kind: "usage", granularity: "day", from: "2026-01-01", to: "2026-12-10" }));
  });

  it("draws the last 30 days, marks the day that carries the missing ones and lists them with a note", async () => {
    const user = userEvent.setup();
    renderPage(<Overview />, { url: "overview", api: fakeApi(data()) });
    expect(await screen.findByRole("group", { name: "Consumption per day over the last 30 days" })).toBeTruthy();
    expect(screen.getAllByRole("button", { pressed: false }).length + screen.getAllByRole("button", { pressed: true }).length).toBe(30);
    await user.click(screen.getByRole("button", { name: "Dec 5: 12 kWh" }));
    const picked = screen.getByTestId("bar-picked");
    expect(picked).toHaveTextContent("December 5");
    expect(picked).toHaveTextContent("Consumption");
    expect(picked).toHaveTextContent("12 kWh");
    expect(picked).toHaveTextContent("Includes the days before");
    // every day has its label under its bar: month and day with two digits each, in the order of the language (English here)
    const axis = screen.getByTestId("bar-x-axis");
    expect(axis).toHaveTextContent("12/05");
    expect(axis).toHaveTextContent("12/01");
    expect(screen.getByRole("button", { name: "Dec 4: no reading" })).toBeTruthy();
    expect(within(screen.getByTestId("missing-days")).getByText("Dec 4")).toBeTruthy();
    expect(screen.getByTestId("catch-up-note")).toHaveTextContent("EVN adds the consumption of the days without a meter reading to the next day");
  });

  it("says that every day has a reading when none is missing", async () => {
    renderPage(<Overview />, { url: "overview", api: fakeApi(series("2026-12-01", "2026-12-09", 5)) });
    expect(await screen.findByTestId("no-missing")).toBeTruthy();
    expect(screen.queryByTestId("catch-up-note")).toBeNull();
  });

  it("has an empty state that links to the accounts when there is no account", async () => {
    renderPage(<Overview />, { url: "overview", api: fakeApi([], { connections: async () => [] }) });
    const box = await screen.findByTestId("no-account");
    expect(within(box).getByRole("link", { name: "Go to Accounts" }).getAttribute("href")).toBe("/w/w1/accounts");
  });

  it("ignores an account whose provider brings no usage", async () => {
    const api = fakeApi([], { providers: async () => [{ id: "evn-p", name: "EVN", enabled: true, specVersion: 1, fields: [], kinds: ["invoice"], tested: true }] });
    renderPage(<Overview />, { url: "overview", api });
    expect(await screen.findByTestId("no-account")).toBeTruthy();
    expect(api.records).not.toHaveBeenCalled();
  });

  it("says so when the account has no reading yet", async () => {
    renderPage(<Overview />, { url: "overview", api: fakeApi([]) });
    expect(await screen.findByTestId("no-data")).toHaveTextContent("No readings yet");
  });

  it("shows why the records could not be read", async () => {
    const api = fakeApi([], { records: async () => Promise.reject(new Error("boom")) });
    renderPage(<Overview />, { url: "overview", api });
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("adds the meters up, or takes the one chosen", async () => {
    const user = userEvent.setup();
    const records = [...series("2026-12-01", "2026-12-09", 5), ...series("2026-12-01", "2026-12-09", 3, { meterId: "m2" })];
    renderPage(<Overview />, { url: "overview", api: fakeApi(records) });
    await screen.findByText("This month so far");
    // both meters: 9 x 8
    expect(stat("This month so far").getByText("72 kWh")).toBeTruthy();
    await user.click(screen.getByRole("combobox", { name: "Meter" }));
    await user.click(await screen.findByRole("option", { name: "Meter m2" }));
    await waitFor(() => expect(stat("This month so far").getByText("27 kWh")).toBeTruthy());
  });

  it("offers the account when there are several", async () => {
    const api = fakeApi(series("2026-12-01", "2026-12-09", 5), { connections: async () => [mkConnection(), mkConnection({ id: "c2", label: "Parents" })] });
    renderPage(<Overview />, { url: "overview", api });
    expect(await screen.findByRole("combobox", { name: "Account" })).toHaveTextContent("Home");
  });

  it("speaks Vietnamese", async () => {
    await i18n.changeLanguage("vi");
    renderPage(<Overview />, { url: "overview", api: fakeApi(data()), lang: "vi" });
    expect(await screen.findByText("Tháng này đến nay")).toBeTruthy();
    expect(screen.getByText("Những ngày không có số liệu")).toBeTruthy();
  });

  describe("alerts", () => {
    const withAlerts = (monthKwh: number[]) => fakeApi(data(), { connections: async () => [mkConnection({ consumerSettingsJson: JSON.stringify({ evn: { alerts: { monthKwh } } }) })] });

    it("shows the next threshold and what is left", async () => {
      renderPage(<Overview />, { url: "overview", api: withAlerts([30, 100, 200]) });
      expect(await screen.findByTestId("alert-line")).toHaveTextContent("Next alert at 100 kWh (46 kWh left)");
      expect(stat("This month so far").getByText("54 kWh")).toBeTruthy();
    });

    it("says when all are passed", async () => {
      renderPage(<Overview />, { url: "overview", api: withAlerts([30, 54]) });
      expect(await screen.findByTestId("alert-line")).toHaveTextContent("All alerts passed");
    });

    it("shows no line without alerts", async () => {
      renderPage(<Overview />, { url: "overview", api: fakeApi(data()) });
      await screen.findByText("This month so far");
      expect(screen.queryByTestId("alert-line")).toBeNull();
    });
  });

  it("compares each of the last months with the same month a year before, and says the difference of the one picked", async () => {
    const month = (periodStart: string, quantity: number) => usageRec(periodStart, quantity, { granularity: "month", meterId: "m1" });
    const api = fakeApi([...data(), month("2026-11-01", 161), month("2025-11-01", 170), month("2026-10-01", 187), month("2025-10-01", 190)]);
    renderPage(<Overview />, { url: "overview", api });
    const card = await screen.findByTestId("year-compare");
    // the readout starts on the latest month
    expect(within(card).getByTestId("compare-picked")).toHaveTextContent("November 2026");
    expect(within(card).getByTestId("compare-picked")).toHaveTextContent("161 kWh");
    expect(within(card).getByTestId("compare-picked")).toHaveTextContent("170 kWh");
    expect(within(card).getByTestId("compare-diff")).toHaveTextContent("-9 kWh (-5.3%)");
    expect(within(card).getAllByTestId("compare-current")).toHaveLength(12);
    // the labels under the pairs are the numbers of the months, short enough to fit twelve side by side
    expect(within(card).getByTestId("compare-x-axis").textContent).toBe("121234567891011");
    await userEvent.setup().click(within(card).getByRole("button", { name: /October 2026: 187 kWh, a year before: 190 kWh/ }));
    expect(within(card).getByTestId("compare-diff")).toHaveTextContent("-3 kWh (-1.6%)");
    // the figures of the days are not mixed with the months
    expect(api.records.mock.calls.some((c) => (c[2] as { granularity?: string }).granularity === "month")).toBe(true);
  });

  it("has no comparison when the provider keeps no history by month", async () => {
    renderPage(<Overview />, { url: "overview", api: fakeApi(data()) });
    await screen.findByText("This month so far");
    expect(screen.queryByTestId("year-compare")).toBeNull();
  });
});
