import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MaskedGroup, MaskedValue } from "./masked-value";

const labels = { showLabel: "Show amount", hideLabel: "Hide amount" };

describe("MaskedValue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is masked by default and a tap reveals, a second tap hides", () => {
    render(
      <MaskedValue masked {...labels}>
        $12.00
      </MaskedValue>,
    );
    expect(screen.getByText("********")).toBeInTheDocument();
    expect(screen.queryByText("$12.00")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show amount" }));
    expect(screen.getByText("$12.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide amount" }));
    expect(screen.getByText("********")).toBeInTheDocument();
  });

  it("reveals with the keyboard", () => {
    render(
      <MaskedValue masked {...labels}>
        $12.00
      </MaskedValue>,
    );
    fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
    expect(screen.getByText("$12.00")).toBeInTheDocument();
  });

  it("hides again after 5 seconds", () => {
    render(
      <MaskedValue masked {...labels}>
        $12.00
      </MaskedValue>,
    );
    fireEvent.click(screen.getByRole("button"));
    act(() => void vi.advanceTimersByTime(4999));
    expect(screen.getByText("$12.00")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByText("********")).toBeInTheDocument();
  });

  it("shows the figure as it is when not masked", () => {
    render(
      <MaskedValue masked={false} {...labels}>
        $12.00
      </MaskedValue>,
    );
    expect(screen.getByText("$12.00")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("does not follow the link around it", () => {
    const onClick = vi.fn((e: { defaultPrevented: boolean }) => e.defaultPrevented);
    render(
      <a href="#x" onClick={onClick}>
        <MaskedValue masked {...labels}>
          $12.00
        </MaskedValue>
      </a>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByText("$12.00")).toBeInTheDocument();
  });
});

describe("MaskedGroup", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a tap on one value shows all of them, one timer hides all, a second tap hides all", () => {
    render(
      <MaskedGroup>
        <MaskedValue masked showLabel="Show amount" hideLabel="Hide amount">
          $1
        </MaskedValue>
        <MaskedValue masked showLabel="Show amount" hideLabel="Hide amount">
          $2
        </MaskedValue>
      </MaskedGroup>,
    );
    fireEvent.click(screen.getAllByRole("button")[1]!);
    expect(screen.getByText("$1")).toBeInTheDocument();
    expect(screen.getByText("$2")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button")[0]!);
    expect(screen.getAllByText("********")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button")[0]!);
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getAllByText("********")).toHaveLength(2);
  });
});
