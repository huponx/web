import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeApi, mkProvider, renderPage } from "../test-utils";
import { IntegrationsPage } from "./Integrations";

describe("accounts", () => {
  it("lists the accounts of the workspace", async () => {
    renderPage(<IntegrationsPage />, { url: "accounts" });
    expect(await screen.findByRole("heading", { name: "Accounts" })).toBeTruthy();
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("connects an account for the consumer evn", async () => {
    const user = userEvent.setup();
    const api = fakeApi([], { providers: async () => [mkProvider({ fields: [{ key: "username", label: "Username", secret: false, optional: false }] })], connections: async () => [] });
    renderPage(<IntegrationsPage />, { url: "accounts", api });
    expect(await screen.findByText("No account is linked yet.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Connect an account" }));
    const dialog = await screen.findByRole("dialog");
    // the consumer of this app is checked from the start
    expect(within(dialog).getByRole("checkbox", { name: "Electricity usage (EVN)" })).toBeChecked();
    await user.click(within(dialog).getByRole("combobox", { name: "Provider" }));
    await user.click(await screen.findByRole("option", { name: "EVN" }));
    await user.type(within(dialog).getByLabelText("Username"), "ann");
    await user.click(within(dialog).getByRole("button", { name: "Connect" }));
    expect(api.createConnection).toHaveBeenCalledWith("w1", expect.objectContaining({ providerId: "evn-p", consumers: ["evn"], values: { username: "ann" } }));
  });
});
