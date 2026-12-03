import { render, screen, within } from "@testing-library/react";
import { BarChart, niceScale } from "./BarChart";
import type { Bar } from "./BarChart";

const legend = { bars: "kWh", line: "EVN average", catchUp: "Includes the days before", none: "No reading" };
const draw = (bars: Bar[], l = legend) => render(<BarChart bars={bars} ariaLabel="chart" first="a" last="b" unit="kWh" legend={l} />);
const entries = () =>
  within(screen.getByTestId("bar-legend"))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

describe("BarChart legend", () => {
  it("names only the colors the chart has: plain bars", () => {
    draw([
      { key: "1", title: "1", value: 3 },
      { key: "2", title: "2", value: 4 },
    ]);
    expect(entries()).toEqual(["kWh"]);
  });

  it("names the line, the catch-up days and the days without a reading when they are drawn", () => {
    draw([
      { key: "1", title: "1", value: 3, line: 4 },
      { key: "2", title: "2", value: 9, line: 4.5, tone: "catchUp" },
      { key: "3", title: "3" },
    ]);
    expect(entries()).toEqual(["kWh", "EVN average", "Includes the days before", "No reading"]);
  });

  it("gives each entry the color of what it names, and the line is not the color of the catch-up days", () => {
    const { container } = draw([
      { key: "1", title: "1", value: 3, line: 4 },
      { key: "2", title: "2", value: 9, line: 4.5, tone: "catchUp" },
    ]);
    const swatches = [...screen.getByTestId("bar-legend").querySelectorAll("li > span")].map((s) => s.className);
    expect(swatches[0]).toContain("bg-primary");
    expect(swatches[1]).toContain("bg-emerald");
    expect(swatches[2]).toContain("bg-amber");
    // the drawing uses the same colors
    expect(container.querySelector('[data-testid="bar-line"]')?.getAttribute("class")).toContain("stroke-emerald");
    expect(container.querySelector("rect.fill-primary")).toBeTruthy();
    expect(container.querySelector("rect.fill-amber-500")).toBeTruthy();
  });

  it("is absent without a legend", () => {
    render(<BarChart bars={[{ key: "1", title: "1", value: 3 }]} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    expect(screen.queryByTestId("bar-legend")).toBeNull();
  });
});

describe("BarChart axes and readout", () => {
  const days: Bar[] = Array.from({ length: 30 }, (_, i) => {
    const d = String(i + 1).padStart(2, "0");
    return {
      key: `2026-11-${d}`,
      label: `${d}/11`,
      title: `${d} Nov: ${i} kWh`,
      heading: `Day ${d}`,
      value: i + 0.5,
      line: 5,
      details: [
        { text: "Consumption", value: `${i} kWh`, tone: "bar" },
        { text: "EVN average", value: "5 kWh", tone: "line" },
      ],
    };
  });

  it("puts a label under every bar, 01/11 to 30/11", () => {
    render(<BarChart bars={days} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    const labels = [...screen.getByTestId("bar-x-axis").children].map((c) => c.textContent);
    expect(labels).toHaveLength(30);
    expect(labels[0]).toBe("01/11");
    expect(labels[29]).toBe("30/11");
  });

  it("has a vertical axis with round values from 0 up to a top that holds the highest bar", () => {
    render(<BarChart bars={days} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    // the highest value is 29.5: the scale goes 0, 10, 20, 30, 40
    expect([...screen.getByTestId("bar-y-axis").children].map((c) => c.textContent)).toEqual(["40", "30", "20", "10", "0"]);
  });

  it("chooses a round scale that holds the highest value, in four steps", () => {
    expect(niceScale(0)).toEqual({ top: 1, step: 0.25 });
    expect(niceScale(154.1)).toEqual({ top: 200, step: 50 });
    expect(niceScale(7.1)).toEqual({ top: 8, step: 2 });
    for (const max of [0.3, 1, 4.9, 12, 99, 154, 1234]) {
      const { top, step } = niceScale(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(top).toBeCloseTo(step * 4);
    }
  });

  it("reads the picked bar as a heading and rows with the colors of the legend", async () => {
    const { container } = render(<BarChart bars={days} ariaLabel="chart" first="a" last="b" unit="kWh" legend={legend} />);
    const picked = screen.getByTestId("bar-picked"); // the last bar until another is picked
    expect(picked).toHaveTextContent("Day 30");
    const rows = within(picked)
      .getAllByRole("term")
      .map((t) => t.textContent);
    expect(rows).toEqual(["Consumption", "EVN average"]);
    const swatches = [...picked.querySelectorAll("dt > span")].map((s) => s.className);
    expect(swatches[0]).toContain("bg-primary");
    expect(swatches[1]).toContain("bg-emerald");
    container.querySelectorAll('[role="button"]')[18]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(await screen.findByText("Day 19")).toBeTruthy();
  });
});

describe("BarChart labels on a small screen", () => {
  const bars = (n: number): Bar[] => Array.from({ length: n }, (_, i) => ({ key: String(i), label: String(i + 1).padStart(2, "0"), title: String(i), value: i }));
  const hidden = () => [...screen.getByTestId("bar-x-axis").children].map((c) => c.className.includes("max-sm:invisible"));

  it("leaves out every second label of a phone, counting from the last bar, and keeps every slot", () => {
    render(<BarChart bars={bars(12)} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    const h = hidden();
    expect(h).toHaveLength(12); // the slots stay: the other labels keep under their bars
    expect(h[11]).toBe(false); // the last (the latest) is always named
    expect(h[10]).toBe(true);
    expect(h[9]).toBe(false);
    expect(h.filter((x) => !x)).toHaveLength(6);
  });

  it("does the same for a month of days, whose labels read from the top", () => {
    render(<BarChart bars={bars(30)} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    const h = hidden();
    expect(h[29]).toBe(false);
    expect(h.filter((x) => !x)).toHaveLength(15);
    expect(screen.getByTestId("bar-x-axis").querySelector("span > span")?.className).toContain("writing-mode");
  });
});

describe("BarChart line with its own axis", () => {
  const months: Bar[] = [
    { key: "10", label: "10/26", title: "Oct", value: 280, line: 9 },
    { key: "11", label: "11/26", title: "Nov", value: 154.1, line: 5.3 },
    { key: "12", label: "12/26", title: "Dec" },
  ];

  it("scales the bars by their values and the line by its own, and shows both axes", () => {
    render(<BarChart bars={months} ariaLabel="chart" first="a" last="b" unit="kWh" lineAxis legend={{ bars: "kWh", line: "avg" }} />);
    expect([...screen.getByTestId("bar-y-axis").children].map((c) => c.textContent)).toEqual(["400", "300", "200", "100", "0"]);
    expect([...screen.getByTestId("bar-y2-axis").children].map((c) => c.textContent)).toEqual(["10", "7.5", "5", "2.5", "0"]);
    expect(screen.getByTestId("bar-line")).toBeTruthy();
  });

  it("has no second axis when the line shares the scale, or when there is no line", () => {
    const { rerender } = render(<BarChart bars={months} ariaLabel="chart" first="a" last="b" unit="kWh" />);
    expect(screen.queryByTestId("bar-y2-axis")).toBeNull();
    rerender(<BarChart bars={months.map((b) => ({ ...b, line: undefined }))} ariaLabel="chart" first="a" last="b" unit="kWh" lineAxis />);
    expect(screen.queryByTestId("bar-y2-axis")).toBeNull();
  });
});
