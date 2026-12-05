import { fireEvent, render, screen } from "@testing-library/react";
import { FitText } from "./fit-text";

// jsdom has no layout: give the box and the figure the widths a browser would measure
function widths(box: number, whole: number) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => box });
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => whole });
}

describe("FitText", () => {
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
  });

  it("shows the whole figure when it fits, with no button", () => {
    widths(200, 120);
    render(<FitText compact="₫1Tr">₫1.000.000</FitText>);
    expect(screen.getByText("₫1.000.000")).toBeTruthy();
    expect(screen.queryByText("₫1Tr")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows the short figure as a button when the whole one is wider than the box, and never scales", () => {
    widths(100, 200);
    render(<FitText compact="₫1T">₫1.000.000.000.000</FitText>);
    const b = screen.getByRole("button", { name: "₫1.000.000.000.000" });
    expect(b.textContent).toBe("₫1T");
    expect(document.querySelector("[style*='scale']")).toBeNull();
  });

  it("opens the whole figure on a tap without reaching the parent", () => {
    widths(100, 200);
    const onParent = vi.fn();
    render(
      <div onClick={onParent}>
        <FitText compact="₫1T">₫1.000.000.000.000</FitText>
      </div>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onParent).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog").textContent).toBe("₫1.000.000.000.000");
  });

  it("cuts with an ellipsis, not a scale, when there is no short figure", () => {
    widths(100, 200);
    render(<FitText>₫1.000.000.000.000</FitText>);
    const el = screen.getByText("₫1.000.000.000.000");
    expect(el.className).toContain("text-ellipsis");
    expect(el.style.transform).toBe("");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
