import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CashFlowChart, LineChart } from "./charts";

const fmt = (v: number) => `${v}`;
const tone = { line: "stroke-red-500", dot: "fill-red-500", swatch: "bg-red-500" };

describe("charts", () => {
  it("draw a pair of bars and a net point per month, and the figures of the last month", () => {
    const { container } = render(
      <CashFlowChart
        data={[
          { label: "Oct", income: 100, expense: 40, net: 60 },
          { label: "Nov", income: 0, expense: 300, net: -300 },
        ]}
        compact={fmt}
        format={fmt}
        labels={{ income: "Income", expense: "Expense", net: "Net" }}
        ariaLabel="Cash flow"
      />,
    );
    expect(screen.getByRole("img", { name: "Cash flow" })).toBeTruthy();
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    expect(screen.getAllByText("Nov")).toHaveLength(2); // the axis and the figures under the chart
    expect(screen.getByText("-300")).toBeTruthy();
  });

  it("draw one month, and nothing but zeros, without breaking", () => {
    const { container } = render(<CashFlowChart data={[{ label: "Nov", income: 0, expense: 0, net: 0 }]} compact={fmt} format={fmt} labels={{ income: "I", expense: "E", net: "N" }} ariaLabel="c" />);
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("draw a line per series, and none when there is nothing to draw", () => {
    const { container, rerender } = render(
      <LineChart
        labels={["Sep", "Oct", "Nov"]}
        series={[
          { id: "a", label: "Food", values: [1, 2, 3], ...tone },
          { id: "b", label: "Home", values: [0, 0, 5], ...tone, dash: "6 3" },
        ]}
        compact={fmt}
        format={fmt}
        ariaLabel="Trends"
      />,
    );
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    expect(screen.getByText("Food")).toBeTruthy();
    expect(container.innerHTML).not.toContain("NaN");
    rerender(<LineChart labels={["Nov"]} series={[]} compact={fmt} format={fmt} ariaLabel="Trends" />);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("draws the first series only at first and toggles the others from the legend", async () => {
    const { container } = render(
      <LineChart
        labels={["Sep", "Oct"]}
        series={[
          { id: "a", label: "Food", values: [1, 2], ...tone },
          { id: "b", label: "Home", values: [3, 4], ...tone },
        ]}
        compact={fmt}
        format={fmt}
        ariaLabel="Trends"
        initialShown={1}
      />,
    );
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    const home = screen.getByRole("button", { name: "Home" });
    expect(home).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(home);
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Food" }));
    await userEvent.click(home);
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelectorAll("polyline")).toHaveLength(0);
  });
});
