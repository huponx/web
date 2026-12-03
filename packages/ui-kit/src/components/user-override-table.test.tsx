import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UserOverrideTable } from "./user-override-table";
import type { UserOverrideTableProps } from "./user-override-table";

function setup(over: Partial<UserOverrideTableProps> = {}) {
  const props: UserOverrideTableProps = {
    defaultValue: 10,
    rows: [{ userId: "u1", name: "Ann", email: "ann@x.test", value: 3, used: 2 }],
    min: 1,
    max: 100,
    canWrite: true,
    searchUsers: vi.fn().mockResolvedValue([{ id: "u2", name: "Bob", email: "bob@x.test" }]),
    onSet: vi.fn(),
    onClear: vi.fn(),
    ...over,
  };
  render(<UserOverrideTable {...props} />);
  return props;
}

describe("UserOverrideTable", () => {
  it("shows the value for everybody and the users with their own, with what they use", () => {
    setup();
    expect(screen.getByTestId("override-default").textContent).toBe("Everybody else: 10");
    expect(screen.getByText("Ann")).toBeTruthy();
    expect(screen.getByText("ann@x.test")).toBeTruthy();
    expect((screen.getByLabelText("Limit: Ann") as HTMLInputElement).value).toBe("3");
  });

  it("says when nobody has a limit of their own", () => {
    setup({ rows: [] });
    expect(screen.getByTestId("override-empty")).toBeTruthy();
  });

  it("saves a changed value only when it is in range", async () => {
    const p = setup();
    const save = screen.getByRole("button", { name: "Save the limit of Ann" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Limit: Ann"), { target: { value: "101" } });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Limit: Ann"), { target: { value: "5" } });
    fireEvent.click(save);
    await waitFor(() => expect(p.onSet).toHaveBeenCalledWith("u1", 5));
  });

  it("removes the limit of a user", async () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Remove the limit of Ann" }));
    await waitFor(() => expect(p.onClear).toHaveBeenCalledWith("u1"));
  });

  it("finds a user and gives them a limit", async () => {
    const p = setup();
    fireEvent.change(screen.getByLabelText("Find a user"), { target: { value: "bob" } });
    fireEvent.submit(screen.getByLabelText("Find a user").closest("form")!);
    const results = await screen.findByTestId("override-results");
    fireEvent.click(within(results).getByRole("button", { name: "Choose Bob" }));
    const form = await screen.findByTestId("override-new");
    fireEvent.change(within(form).getByLabelText("Limit"), { target: { value: "4" } });
    fireEvent.click(within(form).getByRole("button", { name: "Set a limit" }));
    await waitFor(() => expect(p.onSet).toHaveBeenCalledWith("u2", 4));
    expect(p.searchUsers).toHaveBeenCalledWith("bob");
  });

  it("shows an error of a save", async () => {
    setup({ onClear: vi.fn().mockRejectedValue(new Error("nope")) });
    fireEvent.click(screen.getByRole("button", { name: "Remove the limit of Ann" }));
    expect((await screen.findByTestId("override-error")).textContent).toBe("nope");
  });

  it("is read only without write access", () => {
    setup({ canWrite: false });
    expect(screen.queryByRole("button", { name: "Remove the limit of Ann" })).toBeNull();
    expect(screen.queryByLabelText("Find a user")).toBeNull();
    expect((screen.getByLabelText("Limit: Ann") as HTMLInputElement).disabled).toBe(true);
  });
});
