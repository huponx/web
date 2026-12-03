import { act, fireEvent, render, screen } from "@testing-library/react";
import { formatCompactMoney } from "../lib/money";
import { RankedBars } from "./ranked-bars";
import { StatCard, StatGrid, StatGroup } from "./stat-card";
import { StickyBar } from "./sticky-bar";
import { ToastProvider, useToast } from "./toast";
import { progressTone } from "./ui/progress";

describe("progressTone", () => {
  it("is green, then amber from 80% and red from 100%", () => {
    expect([0, 79.9, 80, 99.9, 100, 130].map(progressTone)).toEqual(["success", "success", "warning", "warning", "destructive", "destructive"]);
  });
});

describe("formatCompactMoney", () => {
  it("shortens the amount in major units of the currency", () => {
    expect(formatCompactMoney(2_500_000, "VND", "en")).toBe("2.5M");
    expect(formatCompactMoney(250_000, "USD", "en")).toBe("2.5K"); // 250 000 cents are 2 500 dollars
    expect(formatCompactMoney(0, "VND", "en")).toBe("0");
  });
});

describe("StatCard and StatGrid", () => {
  it("show a figure under its name, in a grid of the columns asked for", () => {
    const { container } = render(
      <StatGrid columns={3}>
        <StatCard label="Income">100</StatCard>
        <StatCard label="Expense">40</StatCard>
      </StatGrid>,
    );
    expect(screen.getByText("Income").nextElementSibling?.textContent).toBe("100");
    expect(container.firstElementChild?.className).toContain("sm:grid-cols-3");
    expect(container.firstElementChild?.className).toContain("grid-cols-2");
  });
});

describe("StatGroup", () => {
  it("shows every figure with its name and its note, in the columns asked for", () => {
    const { container } = render(
      <StatGroup
        columns={3}
        items={[
          { id: "a", label: "Income", value: "100" },
          { id: "b", label: "Expense", value: "40", note: "244% vs last month" },
          { id: "c", label: "Net", value: "60" },
        ]}
      />,
    );
    expect(screen.getByText("Income")).toBeTruthy();
    expect(screen.getByText("40")).toBeTruthy();
    expect(screen.getByText("244% vs last month")).toBeTruthy();
    expect(screen.getAllByText(/^(Income|Expense|Net)$/)).toHaveLength(3); // once each, not one copy for the phone and one for the rest
    expect(container.firstElementChild?.className).toContain("sm:grid-cols-3");
  });
});

describe("RankedBars", () => {
  it("lists the bars with their amount and note, and shows `empty` when there are none", () => {
    const { rerender } = render(
      <RankedBars
        items={[
          { id: "a", label: "Food", amount: "10", note: "(50%)", share: 50 },
          { id: "b", label: "Home", amount: "10", share: 150 },
        ]}
        empty={<p>nothing</p>}
      />,
    );
    expect(screen.getByText("Food")).toBeTruthy();
    expect(screen.getByText("(50%)")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Home" }).getAttribute("aria-valuenow")).toBe("100"); // a share past 100 is held at 100
    rerender(<RankedBars items={[]} empty={<p>nothing</p>} />);
    expect(screen.getByText("nothing")).toBeTruthy();
  });
});

describe("StickyBar", () => {
  it("sticks to the top and takes the layout of the caller", () => {
    render(<StickyBar className="flex gap-2">content</StickyBar>);
    const bar = screen.getByText("content");
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("flex gap-2");
  });
});

function Show({ undo }: { undo?: () => Promise<unknown> }) {
  const toast = useToast();
  return <button onClick={() => toast.show("Saved", undo)}>show</button>;
}

describe("ToastProvider", () => {
  const labels = { undo: "Undo", undoFailed: "Could not undo" };

  it("shows the message with an Undo that runs it, then tells the app", async () => {
    const undo = vi.fn().mockResolvedValue(undefined);
    const onUndone = vi.fn();
    render(
      <ToastProvider labels={labels} onUndone={onUndone}>
        <Show undo={undo} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("show"));
    expect(screen.getByTestId("saved-notice").textContent).toContain("Saved");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(onUndone).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("saved-notice")).toBeNull();
  });

  it("says so when the undo fails, and does not tell the app", async () => {
    const onUndone = vi.fn();
    render(
      <ToastProvider labels={labels} onUndone={onUndone}>
        <Show undo={() => Promise.reject(new Error("no"))} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText("show"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Undo" })));
    expect(screen.getByText("Could not undo")).toBeTruthy();
    expect(onUndone).not.toHaveBeenCalled();
  });
});
