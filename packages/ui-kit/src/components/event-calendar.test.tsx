import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { EventCalendar } from "./event-calendar";
import type { EventCalendarProps, EventTone } from "./event-calendar";

interface Ev {
  id: string;
  date: string;
  tone: EventTone;
}

const events: Ev[] = [
  { id: "b", date: "2026-03-10", tone: "success" },
  { id: "a", date: "2026-03-10", tone: "danger" },
  { id: "c", date: "2026-03-05", tone: "warning" },
  { id: "d", date: "2026-03-20", tone: "neutral" },
  { id: "e", date: "2026-04-01", tone: "danger" },
];

function setup(over: Partial<EventCalendarProps<Ev>> = {}) {
  const props: EventCalendarProps<Ev> = {
    events,
    getDate: (e) => e.date,
    getTone: (e) => e.tone,
    month: "2026-03",
    onMonthChange: vi.fn(),
    selectedDate: "",
    onSelectDate: vi.fn(),
    renderEvent: (e) => <span>event {e.id}</span>,
    locale: "en-US",
    ...over,
  };
  render(<EventCalendar {...props} />);
  return props;
}

describe("EventCalendar", () => {
  it("shows the count of events of each day", () => {
    setup();
    expect(screen.getByTestId("count-2026-03-10")).toHaveTextContent("2");
    expect(screen.getByTestId("count-2026-03-05")).toHaveTextContent("1");
    expect(screen.queryByTestId("count-2026-03-11")).toBeNull();
  });

  it("names the day with its count", () => {
    setup();
    expect(screen.getByRole("button", { name: /March 10, 2026, 2 events/ })).toBeInTheDocument();
  });

  it("colours a day by its most severe tone", () => {
    setup();
    expect(screen.getByTestId("count-2026-03-10")).toHaveAttribute("data-tone", "danger");
    expect(screen.getByTestId("count-2026-03-05")).toHaveAttribute("data-tone", "warning");
    expect(screen.getByTestId("count-2026-03-20")).toHaveAttribute("data-tone", "neutral");
    expect(screen.getByRole("button", { name: /March 10, 2026/ }).className).toContain("bg-red-500/15");
    expect(screen.getByRole("button", { name: /March 5, 2026/ }).className).toContain("bg-orange-500/15");
  });

  it("ranks warning over success and success over neutral", () => {
    setup({
      events: [
        { id: "1", date: "2026-03-02", tone: "neutral" },
        { id: "2", date: "2026-03-02", tone: "success" },
        { id: "3", date: "2026-03-03", tone: "success" },
        { id: "4", date: "2026-03-03", tone: "warning" },
      ],
    });
    expect(screen.getByTestId("count-2026-03-02")).toHaveAttribute("data-tone", "success");
    expect(screen.getByTestId("count-2026-03-03")).toHaveAttribute("data-tone", "warning");
  });

  it("selects a day and lists its events", async () => {
    const props = setup({ selectedDate: "2026-03-10" });
    expect(within(screen.getByRole("region", { name: "Events of 2026-03-10" })).getAllByText(/^event /)).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: /March 5, 2026/ }));
    expect(props.onSelectDate).toHaveBeenCalledWith("2026-03-05");
  });

  it("says a chosen day has no events", () => {
    setup({ selectedDate: "2026-03-11" });
    expect(screen.getByText("No events")).toBeInTheDocument();
  });

  it("lists the agenda of the month by day, then in the order given", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Agenda" }));
    const rows = screen.getAllByText(/^event /).map((n) => n.textContent);
    expect(rows).toEqual(["event c", "event b", "event a", "event d"]);
    expect(screen.queryByText("event e")).toBeNull();
    expect(screen.getByRole("button", { name: "Agenda" })).toHaveAttribute("aria-pressed", "true");
  });

  it("selects a day from the agenda", async () => {
    const props = setup({ defaultView: "agenda" });
    await userEvent.click(screen.getByRole("button", { name: /March 20, 2026/ }));
    expect(props.onSelectDate).toHaveBeenCalledWith("2026-03-20");
  });

  it("tells the month it moved to", async () => {
    const onMonthChange = vi.fn();
    function Harness() {
      const [month, setMonth] = useState("2026-03");
      return (
        <EventCalendar events={events} getDate={(e) => e.date} getTone={(e) => e.tone} month={month} onMonthChange={(m) => (setMonth(m), onMonthChange(m))} selectedDate="" onSelectDate={() => undefined} renderEvent={(e) => e.id} locale="en-US" />
      );
    }
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(onMonthChange).toHaveBeenLastCalledWith("2026-04");
    expect(screen.getByTestId("count-2026-04-01")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(onMonthChange).toHaveBeenLastCalledWith("2026-02");
  });

  it("moves the month in the agenda too", async () => {
    const props = setup({ defaultView: "agenda" });
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(props.onMonthChange).toHaveBeenCalledWith("2026-04");
  });

  it("follows the month of the parent", () => {
    const { rerender } = render(
      <EventCalendar events={events} getDate={(e) => e.date} getTone={(e) => e.tone} month="2026-03" onMonthChange={() => undefined} selectedDate="" onSelectDate={() => undefined} renderEvent={(e) => e.id} locale="en-US" />,
    );
    expect(screen.getByRole("grid", { name: "March 2026" })).toBeInTheDocument();
    rerender(<EventCalendar events={events} getDate={(e) => e.date} getTone={(e) => e.tone} month="2026-04" onMonthChange={() => undefined} selectedDate="" onSelectDate={() => undefined} renderEvent={(e) => e.id} locale="en-US" />);
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeInTheDocument();
    expect(screen.getByTestId("count-2026-04-01")).toHaveTextContent("1");
  });

  it("takes the labels of the app", async () => {
    setup({ selectedDate: "2026-03-11", labels: { monthView: "Lich", agendaView: "Chuong trinh", noEvents: "Khong co", previousMonth: "Thang truoc", eventCount: (n) => `${n} su kien` } });
    expect(screen.getByRole("button", { name: "Lich" })).toBeInTheDocument();
    expect(screen.getByText("Khong co")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thang truoc" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2 su kien/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agenda" })).toBeNull();
  });

  it("writes the days in the locale", async () => {
    setup({ locale: "vi", selectedDate: "2026-03-10" });
    expect(screen.getByRole("heading", { name: /10 tháng 3/ })).toBeInTheDocument();
    expect(screen.getByRole("grid", { name: /tháng 3/i })).toBeInTheDocument();
  });

  it("starts the week on Sunday on request", () => {
    setup({ weekStartsOn: 0 });
    const first = screen.getAllByRole("button").find((b) => b.hasAttribute("data-date"));
    expect(first?.getAttribute("data-date")).toBe("2026-03-01");
  });
});
