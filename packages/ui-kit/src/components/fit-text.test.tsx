import { render, screen } from "@testing-library/react";
import { FitText } from "./fit-text";

// jsdom has no layout: give the box and the figure the widths a browser would measure
function widths(box: number, inner: number) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => box });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => inner });
}

describe("FitText", () => {
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
  });

  it("leaves a figure that fits", () => {
    widths(200, 120);
    render(<FitText>₫1.000.000</FitText>);
    expect(screen.getByText("₫1.000.000").style.transform).toBe("");
  });

  it("scales down a figure wider than its box", () => {
    widths(100, 200);
    render(<FitText>₫1.000.000.000.000</FitText>);
    expect(screen.getByText("₫1.000.000.000.000").style.transform).toBe("scale(0.5)");
  });

  it("does not go below the minimum", () => {
    widths(10, 200);
    render(<FitText min={0.4}>₫1.000.000.000.000</FitText>);
    expect(screen.getByText("₫1.000.000.000.000").style.transform).toBe("scale(0.4)");
  });
});
