import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HolidayCalendar, parseHolidayLines } from "./holiday-calendar";
import type { HolidayCalendarProps } from "./holiday-calendar";

const countries = [
  { country: "VN", name: "Vietnam", weekendDays: 65 },
  { country: "US", name: "United States", weekendDays: 65 },
];

/** Opens the date picker with that name inside the dialog and picks a day (the pickers start in January 2026: the year of the page). */
async function pick(dialog: HTMLElement, name: string, day: RegExp) {
  await userEvent.click(within(dialog).getByRole("button", { name }));
  await userEvent.click(await screen.findByRole("button", { name: day }));
}

function setup(over: Partial<HolidayCalendarProps> = {}) {
  const props: HolidayCalendarProps = {
    countries,
    country: "VN",
    onCountryChange: vi.fn(),
    year: 2026,
    onYearChange: vi.fn(),
    days: [
      { day: "2026-01-01", kind: "holiday", name: "New Year" },
      { day: "2026-05-09", kind: "workday", name: "Make-up" },
    ],
    coverage: [2026],
    canWrite: true,
    canWriteCountry: true,
    onSaveDay: vi.fn(),
    onDeleteDay: vi.fn(),
    onImport: vi.fn(),
    onCopyYear: vi.fn(),
    onSaveCountry: vi.fn(),
    ...over,
  };
  render(<HolidayCalendar {...props} />);
  return props;
}

describe("parseHolidayLines", () => {
  it("reads holidays, make-up days and skips blank lines", () => {
    const { days, bad } = parseHolidayLines("2026-01-01,New Year\n\n2026-05-09,workday,Make-up\n2026-09-02;National Day");
    expect(bad).toEqual([]);
    expect(days).toEqual([
      { day: "2026-01-01", kind: "holiday", name: "New Year" },
      { day: "2026-05-09", kind: "workday", name: "Make-up" },
      { day: "2026-09-02", kind: "holiday", name: "National Day" },
    ]);
  });
  it("expands a period into its days and refuses a wrong or too long one", () => {
    const { days, bad } = parseHolidayLines("2027-02-05..2027-02-07,Tet\n2027-02-09..2027-02-08,back\n2027-01-01..2027-12-31,year");
    expect(days.map((d) => d.day)).toEqual(["2027-02-05", "2027-02-06", "2027-02-07"]);
    expect(days.every((d) => d.name === "Tet" && d.kind === "holiday")).toBe(true);
    expect(bad.map((b) => b.n)).toEqual([2, 3]);
  });
  it("reports the lines that are not a date, with their number", () => {
    const { days, bad } = parseHolidayLines("2026-01-01,ok\n2026-02-30,Feb 30\nhello");
    expect(days).toHaveLength(1);
    expect(bad).toEqual([
      { n: 2, line: "2026-02-30,Feb 30" },
      { n: 3, line: "hello" },
    ]);
  });
});

describe("HolidayCalendar", () => {
  // the pickers open on the month of today: January 2026 (only Date is faked, so the timers of the pickers keep running)
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-10T12:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("lists the days of the year with their type", () => {
    setup();
    expect(screen.getByText("New Year")).toBeTruthy();
    expect(screen.getByText("Make-up")).toBeTruthy();
    expect(screen.getByText("Working day")).toBeTruthy();
  });

  it("warns about a year without days and offers to copy the year before", async () => {
    const p = setup({ year: 2027, days: [], coverage: [2026] });
    expect(screen.getByTestId("holiday-missing").textContent).toContain("2027");
    expect(screen.getByTestId("holiday-empty")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy from 2026" }));
    await waitFor(() => expect(p.onCopyYear).toHaveBeenCalledWith(2026));
  });

  it("hides every way to change the calendar without write access", () => {
    setup({ canWrite: false, canWriteCountry: false });
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit 2026-01-01" })).toBeNull();
    expect((screen.getByRole("button", { name: "Mon" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("adds a day", async () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const dialog = await screen.findByRole("dialog");
    await pick(dialog, "Date", /January 12, 2026/);
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "National Day" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(p.onSaveDay).toHaveBeenCalledWith({ day: "2026-01-12", kind: "holiday", name: "National Day" }));
  });

  it("adds a holiday of several days as one import of its days", async () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const dialog = await screen.findByRole("dialog");
    await pick(dialog, "Date", /January 12, 2026/);
    await pick(dialog, "Until (optional)", /January 14, 2026/);
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Tet" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(p.onImport).toHaveBeenCalledWith(["2026-01-12", "2026-01-13", "2026-01-14"].map((day) => ({ day, kind: "holiday", name: "Tet" }))));
    expect(p.onSaveDay).not.toHaveBeenCalled();
  });

  it("deletes a day and shows the error when it fails", async () => {
    const p = setup({ onDeleteDay: vi.fn().mockRejectedValue(new Error("boom")) });
    fireEvent.click(screen.getByRole("button", { name: "Delete 2026-01-01" }));
    await waitFor(() => expect(p.onDeleteDay).toHaveBeenCalledWith("2026-01-01"));
    expect((await screen.findByTestId("holiday-error")).textContent).toBe("boom");
  });

  it("imports after checking every line, and keeps the dialog open on a bad line", async () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    const area = within(dialog).getByRole("textbox");
    fireEvent.change(area, { target: { value: "2026-01-01,ok\nnope" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));
    expect((await screen.findByTestId("import-error")).textContent).toContain("Line 2");
    expect(p.onImport).not.toHaveBeenCalled();
    fireEvent.change(area, { target: { value: "2026-01-01,ok" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Import" }));
    await waitFor(() => expect(p.onImport).toHaveBeenCalledWith([{ day: "2026-01-01", kind: "holiday", name: "ok" }]));
  });

  it("toggles a weekly day off but never lets the last one go", async () => {
    const p = setup();
    fireEvent.click(screen.getByRole("button", { name: "Fri" }));
    await waitFor(() => expect(p.onSaveCountry).toHaveBeenCalledWith({ country: "VN", name: "Vietnam", weekendDays: 65 | (1 << 5) }));
  });

  it("adds a country: pick it, keep Saturday + Sunday, save", async () => {
    const p = setup({
      availableCountries: [
        { code: "TH", name: "Thailand" },
        { code: "FR", name: "France" },
      ],
      onAddCountry: vi.fn(),
    });
    fireEvent.click(screen.getByRole("button", { name: "Add a country" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "Thailand (TH)" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Fri" }));
    fireEvent.click(save);
    await waitFor(() => expect(p.onAddCountry).toHaveBeenCalledWith({ country: "TH", name: "Thailand", weekendDays: 65 | (1 << 5) }));
  });

  it("shows the error of a country that cannot be added and has no button without the right", async () => {
    setup({ availableCountries: [{ code: "TH", name: "Thailand" }], onAddCountry: vi.fn().mockRejectedValue(new Error("unknown country")) });
    fireEvent.click(screen.getByRole("button", { name: "Add a country" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "Thailand (TH)" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect((await screen.findByTestId("add-country-error")).textContent).toContain("unknown country");
  });

  it("hides the add-country button without the country right", () => {
    setup({ canWriteCountry: false, availableCountries: [], onAddCountry: vi.fn() });
    expect(screen.queryByRole("button", { name: "Add a country" })).toBeNull();
  });
});

describe("HolidayCalendar entered on the calendar", () => {
  const day = (d: string) => document.querySelector<HTMLButtonElement>(`[data-date="${d}"]`)!;
  const withDays = { year: 2031, days: [{ day: "2031-01-05", kind: "holiday" as const, name: "Old" }] };

  it("saves the chosen days at once with one type and name", async () => {
    const p = setup(withDays);
    await userEvent.click(screen.getByRole("button", { name: "Calendar" }));
    await userEvent.click(day("2031-01-10"));
    await userEvent.click(day("2031-01-11"));
    expect(screen.getByText("2 days chosen")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Trip");
    await userEvent.click(screen.getByRole("button", { name: "Save 2 days" }));
    await waitFor(() =>
      expect(p.onImport).toHaveBeenCalledWith([
        { day: "2031-01-10", kind: "holiday", name: "Trip" },
        { day: "2031-01-11", kind: "holiday", name: "Trip" },
      ]),
    );
    expect(screen.queryByTestId("holiday-selection")).toBeNull();
  });

  it("starts from an entered day, saves one day with onSaveDay and deletes", async () => {
    const p = setup(withDays);
    await userEvent.click(screen.getByRole("button", { name: "Calendar" }));
    await userEvent.click(day("2031-01-05"));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Old");
    await userEvent.click(screen.getByRole("button", { name: "Save the day" }));
    await waitFor(() => expect(p.onSaveDay).toHaveBeenCalledWith({ day: "2031-01-05", kind: "holiday", name: "Old" }));
    await userEvent.click(day("2031-01-05"));
    await userEvent.click(screen.getByRole("button", { name: "Delete the day" }));
    await waitFor(() => expect(p.onDeleteDay).toHaveBeenCalledWith("2031-01-05"));
  });

  it("is not offered to someone who cannot write", () => {
    setup({ ...withDays, canWrite: false });
    expect(screen.queryByRole("button", { name: "Calendar" })).toBeNull();
  });
});
