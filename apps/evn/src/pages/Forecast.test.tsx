import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi, invoiceRec, mkConnection, renderPage, series } from "../test-utils";
import { Forecast } from "./Forecast";

describe("forecast", () => {
  // 15 days of 4 kWh: 60 so far, 16 days left, 124 kWh at the end of the month
  const flat = () => series("2026-12-01", "2026-12-15", 4);

  it("projects the month and prices it by tiers and VAT", async () => {
    renderPage(<Forecast />, { url: "forecast", today: "2026-12-16", api: fakeApi(flat()) });
    await screen.findByText("Projected for the month");
    expect(screen.getByText("60 kWh")).toBeTruthy();
    expect(screen.getByText("124 kWh")).toBeTruthy();
    expect(screen.getByTestId("forecast-basis")).toHaveTextContent("4 kWh a day for the 16 days left");
    // 50 x 1,984 + 50 x 2,050 + 24 x 2,380 = 258,820; VAT 8 % = 20,706 (rounded)
    const tiers = within(screen.getByTestId("tiers")).getAllByRole("listitem");
    expect(tiers).toHaveLength(3);
    expect(tiers[2]).toHaveTextContent("100 to 200 kWh");
    expect(tiers[2]).toHaveTextContent("24 kWh at ₫2,380");
    expect(tiers[2]).toHaveTextContent("₫57,120");
    expect(screen.getByTestId("cost-energy")).toHaveTextContent("₫258,820");
    expect(screen.getByTestId("cost-vat")).toHaveTextContent("₫20,706");
    expect(screen.getByTestId("cost-total")).toHaveTextContent("₫279,526");
  });

  it("changes the projection with the method", async () => {
    const user = userEvent.setup();
    // 5 kWh a day for 5 days, then 15 for 4 days: 85 so far
    const records = [...series("2026-12-01", "2026-12-05", 5), ...series("2026-12-06", "2026-12-09", 15)];
    renderPage(<Forecast />, { url: "forecast", api: fakeApi(records) });
    // the whole month: 85 / 9 = 9.44 a day, 22 days left: 292.8
    expect(await screen.findByText("292.8 kWh")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Forecast method" })).toHaveTextContent("Average of the month so far");
    await user.click(screen.getByRole("combobox", { name: "Forecast method" }));
    await user.click(await screen.findByRole("option", { name: "Average of the last 7 days" }));
    // days 3 to 9: 15 + 60 = 75 over 7 days = 10.71 a day: 85 + 235.7
    await waitFor(() => expect(screen.getByText("320.7 kWh")).toBeTruthy());
  });

  it("starts with the method stored in the settings of the account", async () => {
    const consumerSettingsJson = JSON.stringify({ evn: { forecast: "week" } });
    const api = fakeApi(series("2026-12-01", "2026-12-09", 5), { connections: async () => [mkConnection({ consumerSettingsJson })] });
    renderPage(<Forecast />, { url: "forecast", api });
    expect(await screen.findByRole("combobox", { name: "Forecast method" })).toHaveTextContent("Average of the last 7 days");
  });

  it("prices with the tariff of the account", async () => {
    const consumerSettingsJson = JSON.stringify({ evn: { tariff: { tiers: [{ price: 1000 }], vat: 0 }, forecast: "month" } });
    const api = fakeApi(flat(), { connections: async () => [mkConnection({ consumerSettingsJson })] });
    renderPage(<Forecast />, { url: "forecast", today: "2026-12-16", api });
    expect(await screen.findByTestId("cost-total")).toHaveTextContent("₫124,000");
  });

  it("compares the invoice of last month with the estimate for the same kWh", async () => {
    // November: 300 kWh = 99,200 + 102,500 + 238,000 + 299,800 = 739,500; VAT 59,160; 798,660
    const records = [...series("2026-11-01", "2026-11-30", 10), ...series("2026-12-01", "2026-12-09", 5), invoiceRec("2026-11", 800_000, true), invoiceRec("2026-10", 1, true)];
    renderPage(<Forecast />, { url: "forecast", api: fakeApi(records) });
    const box = await screen.findByTestId("invoice-compare");
    await waitFor(() => expect(within(box).getByTestId("invoice-amount")).toHaveTextContent("₫800,000"));
    // the status is next to the title of the card, not among the numbers
    const status = screen.getByTestId("invoice-status");
    expect(status).toHaveTextContent("Paid");
    expect(status.parentElement).toHaveTextContent("Invoice of November 2026");
    expect(within(box).queryByTestId("invoice-status")).toBeNull();
    expect(within(box).getByTestId("invoice-estimate")).toHaveTextContent("₫798,660");
    expect(within(box).getByText("Estimate for the same 300 kWh")).toBeTruthy();
    expect(within(box).getByTestId("invoice-diff")).toHaveTextContent("+₫1,340");
  });

  it("shows an unpaid invoice as such, next to its title, and no status when there is no invoice", async () => {
    const records = [...series("2026-11-01", "2026-11-30", 10), ...series("2026-12-01", "2026-12-09", 5), invoiceRec("2026-11", 800_000, false)];
    const { unmount } = renderPage(<Forecast />, { url: "forecast", api: fakeApi(records) });
    expect(await screen.findByTestId("invoice-status")).toHaveTextContent("Not paid");
    unmount();
    renderPage(<Forecast />, { url: "forecast", api: fakeApi(series("2026-12-01", "2026-12-09", 5)) });
    await screen.findByText("No invoice found for November 2026.");
    expect(screen.queryByTestId("invoice-status")).toBeNull();
  });

  it("says so when there is no invoice for last month", async () => {
    renderPage(<Forecast />, { url: "forecast", api: fakeApi(series("2026-12-01", "2026-12-09", 5)) });
    expect(await screen.findByText("No invoice found for November 2026.")).toBeTruthy();
  });

  it("does not ask for invoices when the provider brings none", async () => {
    const api = fakeApi(series("2026-12-01", "2026-12-09", 5), { providers: async () => [{ id: "evn-p", name: "EVN", enabled: true, specVersion: 1, fields: [], kinds: ["usage"], tested: true, category: "electricity" }] });
    renderPage(<Forecast />, { url: "forecast", api });
    await screen.findByText("Projected for the month");
    // the days and the months of usage, and no invoices
    expect(api.records.mock.calls.map((c) => (c[2] as { kind?: string; granularity?: string }).kind + "/" + (c[2] as { granularity?: string }).granularity)).toEqual(["usage/day", "usage/month"]);
  });

  it("uses the last 7 days while the month has no reading yet and says so", async () => {
    renderPage(<Forecast />, { url: "forecast", today: "2026-12-01", api: fakeApi(series("2026-11-20", "2026-11-30", 10)) });
    expect(await screen.findByTestId("forecast-basis")).toHaveTextContent("No reading this month yet, so the last 7 days are used.");
    expect(screen.getAllByText("0 kWh").length).toBeGreaterThan(0);
    expect(screen.getByText("310 kWh")).toBeTruthy();
  });

  it("has nothing to project without readings", async () => {
    renderPage(<Forecast />, { url: "forecast", api: fakeApi([]) });
    expect(await screen.findByTestId("no-data")).toBeTruthy();
  });

  it("links to the accounts when there is none", async () => {
    renderPage(<Forecast />, { url: "forecast", api: fakeApi([], { connections: async () => [] }) });
    expect(await screen.findByRole("link", { name: "Go to Accounts" })).toBeTruthy();
  });

  describe("alerts", () => {
    const withAlerts = (monthKwh: number[]) => fakeApi(series("2026-12-01", "2026-12-15", 4), { connections: async () => [mkConnection({ consumerSettingsJson: JSON.stringify({ evn: { alerts: { monthKwh } } }) })] });

    it("says which thresholds the projected month would pass", async () => {
      renderPage(<Forecast />, { url: "forecast", today: "2026-12-16", api: withAlerts([100, 124, 200]) });
      expect(await screen.findByTestId("forecast-alerts")).toHaveTextContent("would pass the alerts at 100, 124 kWh");
    });

    it("says when none would be passed, and shows nothing without alerts", async () => {
      const { unmount } = renderPage(<Forecast />, { url: "forecast", today: "2026-12-16", api: withAlerts([200]) });
      expect(await screen.findByTestId("forecast-alerts")).toHaveTextContent("stay below your alerts");
      unmount();
      renderPage(<Forecast />, { url: "forecast", today: "2026-12-16", api: fakeApi(series("2026-12-01", "2026-12-15", 4)) });
      await screen.findByText("Projected for the month");
      expect(screen.queryByTestId("forecast-alerts")).toBeNull();
    });
  });
});
