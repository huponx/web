import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UiMessagesProvider } from "./messages";
import { TypeToConfirmDialog } from "./type-to-confirm-dialog";

function show(onConfirm = vi.fn(), extra: Partial<Parameters<typeof TypeToConfirmDialog>[0]> = {}) {
  render(
    <UiMessagesProvider value={{}}>
      <TypeToConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Reset"
        description="Cannot be undone"
        phrase="RESET"
        inputLabel="Type RESET"
        confirmLabel="Reset now"
        cancelLabel="Cancel"
        onConfirm={onConfirm}
        {...extra}
      />
    </UiMessagesProvider>,
  );
  return onConfirm;
}

describe("TypeToConfirmDialog", () => {
  it("keeps the button off until the exact phrase is typed", async () => {
    const onConfirm = show();
    const button = screen.getByRole("button", { name: "Reset now" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText("Type RESET"), "reset");
    expect(button.disabled).toBe(true);
    await userEvent.clear(screen.getByLabelText("Type RESET"));
    await userEvent.type(screen.getByLabelText("Type RESET"), "RESET");
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("does not submit with Enter before the phrase is right", async () => {
    const onConfirm = show();
    await userEvent.type(screen.getByLabelText("Type RESET"), "RES{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
