import { render, screen } from "@testing-library/react";
import { StatCard, StatGroup } from "./stat-card";

function widths(box: number, whole: number) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => box });
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => whole });
}

describe("StatCard compact", () => {
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
  });

  it("shows the short figure in a card when the whole one overflows", () => {
    widths(100, 200);
    render(
      <StatCard label="Net" compact="1T ₫">
        1.000.000.000.000 ₫
      </StatCard>,
    );
    expect(screen.getByRole("button", { name: "1.000.000.000.000 ₫" }).textContent).toBe("1T ₫");
  });

  it("passes compact through a group", () => {
    widths(100, 200);
    render(<StatGroup items={[{ id: "a", label: "In", value: "805.825 ₫", compact: "805,8N ₫" }]} />);
    expect(screen.getByRole("button", { name: "805.825 ₫" }).textContent).toBe("805,8N ₫");
  });
});
