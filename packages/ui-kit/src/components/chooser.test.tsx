import { fireEvent, render, screen } from "@testing-library/react";
import { Chooser } from "./chooser";

describe("Chooser", () => {
  const options = [
    { key: "", label: "Default", render: "D" },
    { key: "red", label: "Red", render: "R" },
    { key: "blue", label: "Blue", render: "B" },
  ];

  it("shows the chosen tile as checked and reports a choice", () => {
    const onChange = vi.fn();
    render(<Chooser legend="Colour" value="red" onChange={onChange} options={options} />);
    expect(screen.getByRole("radiogroup", { name: "Colour" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Red" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Blue" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(onChange).toHaveBeenCalledWith("blue");
    fireEvent.click(screen.getByRole("radio", { name: "Default" }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("is one stop for Tab: the chosen tile, or the first when none is chosen", () => {
    const { rerender } = render(<Chooser legend="Colour" value="blue" onChange={() => undefined} options={options} />);
    expect(options.map((o) => screen.getByRole("radio", { name: o.label }).getAttribute("tabindex"))).toEqual(["-1", "-1", "0"]);
    rerender(<Chooser legend="Colour" value="unknown" onChange={() => undefined} options={options} />);
    expect(options.map((o) => screen.getByRole("radio", { name: o.label }).getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
  });

  it("moves to the next and the previous tile with the arrow keys, choosing it, and goes round at the ends", () => {
    const onChange = vi.fn();
    render(<Chooser legend="Colour" value="red" onChange={onChange} options={options} />);
    const tile = (name: string) => screen.getByRole("radio", { name });
    tile("Red").focus();
    fireEvent.keyDown(tile("Red"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(tile("Blue"));
    expect(onChange).toHaveBeenLastCalledWith("blue");
    fireEvent.keyDown(tile("Blue"), { key: "ArrowDown" }); // past the last: back to the first
    expect(document.activeElement).toBe(tile("Default"));
    expect(onChange).toHaveBeenLastCalledWith("");
    fireEvent.keyDown(tile("Default"), { key: "ArrowLeft" }); // before the first: the last
    expect(document.activeElement).toBe(tile("Blue"));
    fireEvent.keyDown(tile("Blue"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(tile("Red"));
    expect(onChange).toHaveBeenLastCalledWith("red");
  });

  it("goes to the first and the last tile with Home and End, and leaves other keys alone", () => {
    const onChange = vi.fn();
    render(<Chooser legend="Colour" value="red" onChange={onChange} options={options} />);
    const tile = (name: string) => screen.getByRole("radio", { name });
    tile("Red").focus();
    fireEvent.keyDown(tile("Red"), { key: "End" });
    expect(document.activeElement).toBe(tile("Blue"));
    fireEvent.keyDown(tile("Blue"), { key: "Home" });
    expect(document.activeElement).toBe(tile("Default"));
    onChange.mockClear();
    fireEvent.keyDown(tile("Default"), { key: "a" });
    expect(onChange).not.toHaveBeenCalled();
  });
});
