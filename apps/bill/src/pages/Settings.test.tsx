import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { apiError, fakeApi, READ, renderPage } from "../test-utils";
import { SettingsPage } from "./Settings";

describe("settings", () => {
  it("saves the time zone", async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderPage(<SettingsPage />, { url: "settings", api });
    const select = await screen.findByRole("combobox", { name: "Time zone" });
    expect(select).toHaveTextContent("Asia/Ho_Chi_Minh");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.click(select);
    await user.click(await screen.findByRole("option", { name: "Europe/Paris" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ timezone: "Europe/Paris" }));
    expect(await screen.findByText("Time zone saved.")).toBeTruthy();
  });

  it("shows why it could not be saved", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ updateSettings: async () => Promise.reject(apiError("invalid_timezone", "bad zone", "invalid_argument")) });
    renderPage(<SettingsPage />, { url: "settings", api });
    await user.click(await screen.findByRole("combobox", { name: "Time zone" }));
    await user.click(await screen.findByRole("option", { name: "Europe/Paris" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This time zone is not valid.")).toBeTruthy();
  });

  it("can be read but not changed without the permission to write", async () => {
    renderPage(<SettingsPage />, { url: "settings", perms: READ });
    expect(await screen.findByRole("combobox", { name: "Time zone" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("shows the notification switches as stored and stores a toggle at once, keeping the others", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ settings: async () => ({ timezone: "Asia/Ho_Chi_Minh", notifications: { due: true, assignment: false, review: true } }) });
    renderPage(<SettingsPage />, { url: "settings", api });
    const due = await screen.findByRole("switch", { name: "Reminders of due dates" });
    expect(due.getAttribute("aria-checked")).toBe("true");
    const assignment = screen.getByRole("switch", { name: "A bill given to a member" });
    expect(assignment.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("switch", { name: "A payment needs a decision" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText("Only an owner or an admin of the workspace can change these.")).toBeNull();
    await user.click(assignment);
    // no Save button: one call per toggle, with the saved state plus the change, and no time zone
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ notifications: { due: true, assignment: true, review: true } }));
  });

  it("shows the switches to a member but does not let them change them", async () => {
    const api = fakeApi();
    renderPage(<SettingsPage />, { url: "settings", role: "member", family: true, api });
    expect(await screen.findByRole("switch", { name: "Reminders of due dates" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "A bill given to a member" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "A payment needs a decision" })).toBeDisabled();
    expect(screen.getByText("Only an owner or an admin of the workspace can change these.")).toBeTruthy();
  });
});
