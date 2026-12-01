import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutoSaveSwitchRow } from "./auto-save-switch-row";

const sw = () => screen.getByRole("switch", { name: "Export" }) as HTMLButtonElement;

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

describe("AutoSaveSwitchRow", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("flips at once, is locked while saving, then shows Saved for 1.5 s", async () => {
    const d = deferred();
    const onSave = vi.fn(() => d.promise);
    render(<AutoSaveSwitchRow label="Export" checked={false} onSave={onSave} />);
    fireEvent.click(sw());
    expect(onSave).toHaveBeenCalledWith(true);
    expect(sw().getAttribute("aria-checked")).toBe("true");
    expect(sw().disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Saving…");
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(document.querySelector(".animate-spin")).toBeTruthy();
    await act(async () => d.resolve());
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByRole("status").textContent).toBe("Saved");
    expect(sw().disabled).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByRole("status").textContent).toBe("");
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });

  it("puts the switch back and shows the error when the save fails", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("boom"));
    render(<AutoSaveSwitchRow label="Export" checked={false} onSave={onSave} />);
    await act(async () => {
      fireEvent.click(sw());
    });
    expect(sw().getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("boom")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("follows the stored value when it changes", () => {
    const { rerender } = render(<AutoSaveSwitchRow label="Export" checked={false} onSave={vi.fn()} />);
    rerender(<AutoSaveSwitchRow label="Export" checked onSave={vi.fn()} />);
    expect(sw().getAttribute("aria-checked")).toBe("true");
  });
});
