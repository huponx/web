import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CollapsibleGroup } from "./collapsible-group";

describe("CollapsibleGroup", () => {
  it("shows its content only while it is open and tells the state to assistive tech", () => {
    const { rerender } = render(
      <CollapsibleGroup title="Used (3)" open={false} onToggle={() => undefined} testId="used">
        <p>inside</p>
      </CollapsibleGroup>,
    );
    expect(screen.queryByText("inside")).toBeNull();
    expect(screen.getByTestId("used-toggle").getAttribute("aria-expanded")).toBe("false");
    rerender(
      <CollapsibleGroup title="Used (3)" open onToggle={() => undefined} testId="used">
        <p>inside</p>
      </CollapsibleGroup>,
    );
    expect(screen.getByText("inside")).toBeTruthy();
    expect(screen.getByTestId("used-toggle").getAttribute("aria-expanded")).toBe("true");
  });

  it("asks to toggle when the header is clicked", () => {
    const onToggle = vi.fn();
    render(<CollapsibleGroup title="Archived" open={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Archived" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
