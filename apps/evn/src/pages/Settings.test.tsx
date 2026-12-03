import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { fakeApi, mkConnection, renderPage } from "../test-utils";
import { SettingsPage } from "./Settings";

describe("settings", () => {
  it("shows the default tariff when nothing is stored", async () => {
    renderPage(<SettingsPage />, { url: "settings" });
    expect(await screen.findByLabelText("Tier 1: up to (kWh)")).toHaveValue("50");
    expect(screen.getByLabelText("Tier 1: price (VND per kWh)")).toHaveValue("1984");
    expect(screen.getByLabelText("Tier 5: up to (kWh)")).toHaveValue("400");
    expect(screen.getByLabelText("Tier 6: price (VND per kWh)")).toHaveValue("3460");
    expect(screen.getByText("Above 400 kWh")).toBeTruthy();
    expect(screen.getByLabelText("VAT (%)")).toHaveValue("8");
    expect(screen.getByRole("combobox", { name: "Forecast method" })).toHaveTextContent("Average of the month so far");
  });

  it("saves the whole settings on the connection, with the consumer evn added", async () => {
    const user = userEvent.setup();
    const api = fakeApi([], { connections: async () => [mkConnection({ consumers: [], consumerSettingsJson: "" })] });
    renderPage(<SettingsPage />, { url: "settings", api });
    const price = await screen.findByLabelText("Tier 1: price (VND per kWh)");
    await user.clear(price);
    await user.type(price, "2000");
    const vat = screen.getByLabelText("VAT (%)");
    await user.clear(vat);
    await user.type(vat, "10");
    await user.click(screen.getByRole("combobox", { name: "Forecast method" }));
    await user.click(await screen.findByRole("option", { name: "Average of the last 7 days" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateConnection).toHaveBeenCalledTimes(1));
    const [ws, id, change] = api.updateConnection.mock.calls[0] as [string, string, { consumers: string[]; consumerSettingsJson: string }];
    expect([ws, id]).toEqual(["w1", "c1"]);
    expect(change.consumers).toEqual(["evn"]);
    const tiers = DEFAULT_SETTINGS.tariff.tiers.map((t, i) => (i === 0 ? { ...t, price: 2000 } : t));
    expect(JSON.parse(change.consumerSettingsJson)).toEqual({ evn: { tariff: { tiers, vat: 0.1 }, forecast: "week" } });
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
  });

  it("keeps the other consumers and their settings", async () => {
    const user = userEvent.setup();
    const bill = { direction: "payable", visibility: "shared" };
    const api = fakeApi([], { connections: async () => [mkConnection({ consumers: ["bill"], consumerSettingsJson: JSON.stringify({ bill, evn: { forecast: "month" } }) })] });
    renderPage(<SettingsPage />, { url: "settings", api });
    await screen.findByLabelText("VAT (%)");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateConnection).toHaveBeenCalledTimes(1));
    const change = api.updateConnection.mock.calls[0]![2] as { consumers: string[]; consumerSettingsJson: string };
    expect(change.consumers).toEqual(["bill", "evn"]);
    expect(JSON.parse(change.consumerSettingsJson)).toEqual({ bill, evn: DEFAULT_SETTINGS });
  });

  it("reads back what is stored", async () => {
    const evn = { tariff: { tiers: [{ upTo: 100, price: 1500 }, { price: 2500 }], vat: 0.1 }, forecast: "week" };
    const api = fakeApi([], { connections: async () => [mkConnection({ consumerSettingsJson: JSON.stringify({ evn }) })] });
    renderPage(<SettingsPage />, { url: "settings", api });
    expect(await screen.findByLabelText("Tier 1: up to (kWh)")).toHaveValue("100");
    expect(screen.getByLabelText("Tier 2: price (VND per kWh)")).toHaveValue("2500");
    expect(screen.getByLabelText("VAT (%)")).toHaveValue("10");
    expect(screen.queryByLabelText("Tier 3: price (VND per kWh)")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Forecast method" })).toHaveTextContent("Average of the last 7 days");
  });

  it("refuses thresholds that do not increase, a negative price and a VAT above 100, and saves nothing", async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderPage(<SettingsPage />, { url: "settings", api });
    const upTo = await screen.findByLabelText("Tier 2: up to (kWh)");
    await user.clear(upTo);
    await user.type(upTo, "40");
    const price = screen.getByLabelText("Tier 3: price (VND per kWh)");
    await user.clear(price);
    await user.type(price, "-5");
    const vat = screen.getByLabelText("VAT (%)");
    await user.clear(vat);
    await user.type(vat, "150");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Tier 2: this must be higher than the tier before.")).toBeTruthy();
    expect(screen.getByText("Tier 3: enter a price of 0 or more.")).toBeTruthy();
    expect(screen.getByText("Enter a VAT between 0 and 100.")).toBeTruthy();
    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("restores the defaults in the form without saving", async () => {
    const user = userEvent.setup();
    const evn = { tariff: { tiers: [{ upTo: 100, price: 1500 }, { price: 2500 }], vat: 0.1 }, forecast: "week" };
    const api = fakeApi([], { connections: async () => [mkConnection({ consumerSettingsJson: JSON.stringify({ evn }) })] });
    renderPage(<SettingsPage />, { url: "settings", api });
    await screen.findByLabelText("Tier 1: up to (kWh)");
    await user.click(screen.getByRole("button", { name: "Restore defaults" }));
    expect(screen.getByLabelText("Tier 1: up to (kWh)")).toHaveValue("50");
    expect(screen.getByLabelText("Tier 6: price (VND per kWh)")).toHaveValue("3460");
    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("shows why it could not be saved", async () => {
    const user = userEvent.setup();
    const api = fakeApi([], { updateConnection: async () => Promise.reject(new Error("boom")) });
    renderPage(<SettingsPage />, { url: "settings", api });
    await screen.findByLabelText("VAT (%)");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("links to the accounts when there is none", async () => {
    renderPage(<SettingsPage />, { url: "settings", api: fakeApi([], { connections: async () => [] }) });
    expect(await screen.findByRole("link", { name: "Go to Accounts" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  describe("alerts", () => {
    const withStored = (evn: unknown, bill?: unknown) => fakeApi([], { connections: async () => [mkConnection({ consumerSettingsJson: JSON.stringify({ ...(bill ? { bill } : {}), evn }) })] });
    const payload = (api: ReturnType<typeof fakeApi>) => JSON.parse((api.updateConnection.mock.calls[0]![2] as { consumerSettingsJson: string }).consumerSettingsJson) as Record<string, unknown>;

    it("shows the stored thresholds, adds and removes them", async () => {
      const user = userEvent.setup();
      renderPage(<SettingsPage />, { url: "settings", api: withStored({ alerts: { monthKwh: [200, 300] }, extra: 1 }) });
      expect(await screen.findByLabelText("Alert 1 (kWh in the month)")).toHaveValue("200");
      expect(screen.getByLabelText("Alert 2 (kWh in the month)")).toHaveValue("300");
      await user.click(screen.getByRole("button", { name: "Remove alert 1" }));
      expect(screen.getByLabelText("Alert 1 (kWh in the month)")).toHaveValue("300");
      await user.click(screen.getByRole("button", { name: "Add an alert" }));
      expect(screen.getByLabelText("Alert 2 (kWh in the month)")).toHaveValue("");
      for (let i = 0; i < 3; i++) await user.click(screen.getByRole("button", { name: "Add an alert" }));
      expect(screen.getByLabelText("Alert 5 (kWh in the month)")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Add an alert" })).toBeDisabled();
    });

    it("fills the tier boundaries of the tariff as shown in the form", async () => {
      const user = userEvent.setup();
      renderPage(<SettingsPage />, { url: "settings" });
      await user.click(await screen.findByRole("button", { name: "Use the tariff tiers" }));
      expect(["1", "2", "3", "4", "5"].map((n) => (screen.getByLabelText(`Alert ${n} (kWh in the month)`) as HTMLInputElement).value)).toEqual(["50", "100", "200", "300", "400"]);
      const upTo = screen.getByLabelText("Tier 1: up to (kWh)");
      await user.clear(upTo);
      await user.type(upTo, "60");
      await user.click(screen.getByRole("button", { name: "Use the tariff tiers" }));
      expect(screen.getByLabelText("Alert 1 (kWh in the month)")).toHaveValue("60");
    });

    it("refuses duplicates and bad numbers and saves nothing", async () => {
      const user = userEvent.setup();
      const api = withStored({ alerts: { monthKwh: [200] } });
      renderPage(<SettingsPage />, { url: "settings", api });
      await screen.findByLabelText("Alert 1 (kWh in the month)");
      await user.click(screen.getByRole("button", { name: "Add an alert" }));
      await user.type(screen.getByLabelText("Alert 2 (kWh in the month)"), "200");
      await user.click(screen.getByRole("button", { name: "Add an alert" }));
      await user.type(screen.getByLabelText("Alert 3 (kWh in the month)"), "1.25");
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(await screen.findByText("Alert 2: this threshold is already in the list.")).toBeTruthy();
      expect(screen.getByText("Alert 3: use at most one decimal.")).toBeTruthy();
      expect(api.updateConnection).not.toHaveBeenCalled();
    });

    it("saves tariff, forecast and alerts in one payload and keeps everything else", async () => {
      const user = userEvent.setup();
      const bill = { direction: "payable" };
      const api = withStored({ forecast: "month", extra: { a: 1 } }, bill);
      renderPage(<SettingsPage />, { url: "settings", api });
      await user.click(await screen.findByRole("button", { name: "Use the tariff tiers" }));
      await user.click(screen.getByRole("button", { name: "Remove alert 1" }));
      await user.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.updateConnection).toHaveBeenCalledTimes(1));
      expect(payload(api)).toEqual({ bill, evn: { extra: { a: 1 }, ...DEFAULT_SETTINGS, alerts: { monthKwh: [100, 200, 300, 400] } } });
    });

    it("removes the alerts from the payload when the list is empty", async () => {
      const user = userEvent.setup();
      const api = withStored({ alerts: { monthKwh: [200] } });
      renderPage(<SettingsPage />, { url: "settings", api });
      await user.click(await screen.findByRole("button", { name: "Remove alert 1" }));
      await user.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(api.updateConnection).toHaveBeenCalledTimes(1));
      expect(payload(api)).toEqual({ evn: DEFAULT_SETTINGS });
    });
  });

  it("adds and removes tiers and saves the tariff with them", async () => {
    const user = userEvent.setup();
    const api = fakeApi([], { connections: async () => [mkConnection({ consumers: ["evn"], consumerSettingsJson: "" })] });
    renderPage(<SettingsPage />, { url: "settings", api });
    await screen.findByLabelText("Tier 1: up to (kWh)");
    // two tiers out (the 2nd and the 3rd), one in: 6 - 2 + 1
    await user.click(screen.getByRole("button", { name: "Remove tier 2" }));
    await user.click(screen.getByRole("button", { name: "Remove tier 2" }));
    await user.click(screen.getByRole("button", { name: "Add a tier" }));
    expect(screen.getAllByTestId(/^tier-\d+$/)).toHaveLength(5);
    // the new tier goes before the last one, 50 kWh above the tier before it (400 -> 450), with the price of the last tier
    const upTo = screen.getByLabelText("Tier 4: up to (kWh)") as HTMLInputElement;
    expect(upTo.value).toBe("450");
    expect(screen.getByLabelText("Tier 4: price (VND per kWh)")).toHaveValue("3460");
    await user.clear(upTo);
    await user.type(upTo, "500");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateConnection).toHaveBeenCalledTimes(1));
    const change = api.updateConnection.mock.calls[0]![2] as { consumerSettingsJson: string };
    expect(JSON.parse(change.consumerSettingsJson).evn.tariff.tiers).toEqual([{ upTo: 50, price: 1984 }, { upTo: 300, price: 2998 }, { upTo: 400, price: 3350 }, { upTo: 500, price: 3460 }, { price: 3460 }]);
  });
});
