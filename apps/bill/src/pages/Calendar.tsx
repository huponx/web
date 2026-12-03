import { Card, CardContent, ErrorAlert, EventCalendar, Loading, PageTitle, useLoad } from "@huponx/ui-kit";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Bill } from "../billApi";
import { BillLine } from "../components/BillLine";
import { useBill } from "../context";
import { toneOf } from "../lib/status";

const dateOf = (b: Bill) => b.dueOn;
const toneOfBill = (b: Bill) => toneOf(b.status);
/** A month has few bills, but a limit stops a loop that never ends. */
const MAX_PAGES = 20;

/** The bills of a month on a grid (a day shows how many are due, in the colour of the worst one) and as an agenda. */
export function CalendarPage() {
  const { t } = useTranslation();
  const { api, month, setMonth, lang, tick, today } = useBill();
  const [selected, setSelected] = useState(today());
  const r = useLoad(async () => {
    const all: Bill[] = [];
    let token = "";
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await api.bills({ month, pageSize: 100, sort: "due_on" }, token);
      all.push(...page.items);
      token = page.next;
      if (!token) break;
    }
    return all;
  }, [api, month, tick]);
  const labels = {
    view: t("calendar.view"),
    monthView: t("calendar.month"),
    agendaView: t("calendar.agenda"),
    previousMonth: t("common.previousMonth"),
    nextMonth: t("common.nextMonth"),
    noEvents: t("calendar.noBills"),
    eventCount: (count: number) => t("calendar.count", { count }),
    dayEvents: (date: string) => t("calendar.dayBills", { date }),
  };
  return (
    <>
      <PageTitle>{t("nav.calendar")}</PageTitle>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={t("calendar.legend")}>
        {(["danger", "warning", "success", "neutral"] as const).map((tone) => (
          <li key={tone}>{t(`calendar.tone.${tone}`)}</li>
        ))}
      </ul>
      {r.loading ? <Loading /> : <ErrorAlert error={r.error} />}
      {r.data ? (
        <Card>
          <CardContent>
            <EventCalendar<Bill>
              events={r.data}
              getDate={dateOf}
              getTone={toneOfBill}
              month={month}
              onMonthChange={setMonth}
              selectedDate={selected}
              onSelectDate={setSelected}
              renderEvent={(b) => <BillLine bill={b} hideDue />}
              locale={lang}
              labels={labels}
            />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
