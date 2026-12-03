import {
  Badge,
  Button,
  Card,
  CardContent,
  cn,
  Collapse,
  ErrorAlert,
  FIELD_BOX,
  LoadMore,
  Loading,
  MonthStepper,
  PageTitle,
  SelectField,
  StickyBar,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
  thisMonth,
  ToggleGroup,
  ToggleGroupItem,
  usePaged,
} from "@huponx/ui-kit";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CalendarDays, ChevronDown, Plus, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Bill, Direction, Tab } from "../billApi";
import { BillForm } from "../components/BillForm";
import { BillLine } from "../components/BillLine";
import { MemberSelect } from "../components/MemberSelect";
import { useBill } from "../context";
import { dayGroups, dayName } from "../lib/dayGroups";
import { useDebounced } from "../lib/useDebounced";
import { useMediaQuery } from "../lib/useMediaQuery";

export const TABS: Tab[] = ["all", "upcoming", "due_today", "overdue", "paid", "unpaid"];
const ANY = "any";

/** One filter: on a phone the panel shows each with its label on its own line; from `md` up they sit in a row and the placeholder says what it is. */
function FilterCell({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span aria-hidden="true" className="text-sm font-medium md:hidden">
        {label}
      </span>
      {children}
    </div>
  );
}

/** The bills the person may see, by tab, search, category, member, month and sort. */
export function Bills() {
  const { t } = useTranslation();
  const { api, workspace, canWrite, family, tick, reload, lang, categories, today } = useBill();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const templateId = params.get("template") ?? "";
  const first = params.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(first && TABS.includes(first) ? first : "all");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const [direction, setDirection] = useState<Direction | "">("");
  const [categoryId, setCategoryId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState<"due_on" | "amount">("due_on");
  const [descending, setDescending] = useState(false);
  const [creating, setCreating] = useState(false);
  // on a phone the filters are folded behind a button (as in the transactions of Money); from md up they are always shown
  const [showFilters, setShowFilters] = useState(false);
  const wide = useMediaQuery("(min-width: 768px)");
  const list = usePaged(
    (token) => api.bills({ tab, query, direction, financeCategoryId: categoryId, memberId, month, sort, descending, templateId }, token),
    [api, tab, query, direction, categoryId, memberId, month, sort, descending, templateId, tick],
  );
  const clearFilters = () => {
    setSearch("");
    setDirection("");
    setCategoryId("");
    setMemberId("");
    setMonth("");
  };
  const activeFilters = [query, direction, categoryId, memberId, month].filter(Boolean).length;
  const words = { today: t("bills.day.today"), tomorrow: t("bills.day.tomorrow"), yesterday: t("bills.day.yesterday") };
  const filtered = activeFilters > 0 || !!templateId;
  return (
    <>
      <PageTitle
        actions={
          canWrite ? (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              {t("bills.new")}
            </Button>
          ) : undefined
        }
      >
        {t("nav.bills")}
      </PageTitle>
      <StickyBar className="flex flex-col gap-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          {/* three to a row on a phone (six tabs in one line do not fit), one line from sm up */}
          <TabsList className="grid h-auto w-full grid-cols-3 sm:inline-flex sm:w-fit">
            {/* a line between the two rows of a phone, so each tab reads as one of its own */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-border sm:hidden" />
            {TABS.map((x) => (
              <TabsTrigger key={x} value={x} className="sm:flex-none">
                {t(`tab.${x}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex items-center justify-end gap-2 md:hidden">
          <Button type="button" variant="outline" size="sm" aria-expanded={showFilters} onClick={() => setShowFilters((o) => !o)} data-testid="toggle-filters">
            <SlidersHorizontal aria-hidden="true" />
            {t("bills.filters")}
            {activeFilters > 0 ? <Badge>{activeFilters}</Badge> : null}
          </Button>
        </div>
      </StickyBar>
      {/* a Collapse that is empty takes no room: closed on a phone there is no gap between the button and the list */}
      <Collapse>
        {wide || showFilters ? (
          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="grid gap-3 md:flex md:flex-wrap md:items-end md:gap-2">
                <FilterCell label={t("bills.search")} className="md:w-52">
                  <TextField hideLabel label={t("bills.search")} type="search" placeholder={t("bills.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
                </FilterCell>
                <FilterCell label={t("bills.direction")} className="md:w-48">
                  <SelectField
                    hideLabel
                    label={t("bills.direction")}
                    value={direction || ANY}
                    onValueChange={(v) => setDirection(v === ANY ? "" : (v as Direction))}
                    options={[
                      { value: ANY, label: t("bills.allDirections") },
                      { value: "payable", label: t("direction.payable") },
                      { value: "receivable", label: t("direction.receivable") },
                    ]}
                  />
                </FilterCell>
                <FilterCell label={t("bills.category")} className="md:w-44">
                  <SelectField
                    hideLabel
                    label={t("bills.category")}
                    value={categoryId || ANY}
                    onValueChange={(v) => setCategoryId(v === ANY ? "" : v)}
                    options={[{ value: ANY, label: t("bills.allCategories") }, ...categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name }))]}
                  />
                </FilterCell>
                {family ? (
                  <FilterCell label={t("bills.member")} className="md:w-40">
                    <MemberSelect hideLabel label={t("bills.member")} value={memberId} onChange={setMemberId} any={t("bills.allMembers")} />
                  </FilterCell>
                ) : null}
                <FilterCell label={t("bills.month")} className={month ? undefined : "md:w-44"}>
                  {month ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <MonthStepper value={month} onChange={setMonth} locale={lang} labels={{ previous: t("common.previousMonth"), next: t("common.nextMonth"), thisMonth: t("common.thisMonth") }} />
                      <Button variant="ghost" size="sm" onClick={() => setMonth("")}>
                        <X aria-hidden="true" />
                        {t("bills.anyMonth")}
                      </Button>
                    </div>
                  ) : (
                    // a button that looks like the select boxes next to it: one tap picks this month, the stepper then moves it
                    <button type="button" className={cn(FIELD_BOX, "text-muted-foreground")} onClick={() => setMonth(thisMonth())}>
                      {/* a div: the box styles its direct spans as the one-line value of a select */}
                      <div className="flex min-w-0 items-center gap-2">
                        <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t("bills.byMonth")}</span>
                      </div>
                      <ChevronDown className="size-4 opacity-50" aria-hidden="true" />
                    </button>
                  )}
                </FilterCell>
              </div>
              <div className="grid gap-3 md:flex md:flex-wrap md:items-center md:gap-2">
                {templateId ? (
                  <Button variant="ghost" size="sm" className="w-fit" onClick={() => nav(`/w/${workspace.id}/bills`)}>
                    <X aria-hidden="true" />
                    {t("bills.onePeriodsOnly")}
                  </Button>
                ) : null}
                {filtered && !templateId ? (
                  <Button variant="ghost" size="sm" className="w-fit" onClick={clearFilters}>
                    <X aria-hidden="true" />
                    {t("bills.clearFilters")}
                  </Button>
                ) : null}
                <div className="grid gap-3 md:ml-auto md:flex md:items-center md:gap-2">
                  <FilterCell label={t("bills.sort")} className="md:flex-row md:items-center md:gap-2">
                    {/* from md up the label is the text before the box (on a phone it is the label above) */}
                    <span aria-hidden="true" className="text-sm text-muted-foreground max-md:hidden">
                      {t("bills.sort")}
                    </span>
                    <div className="md:w-40">
                      <SelectField
                        hideLabel
                        label={t("bills.sort")}
                        value={sort}
                        onValueChange={(v) => setSort(v as "due_on" | "amount")}
                        options={[
                          { value: "due_on", label: t("bills.sortDue") },
                          { value: "amount", label: t("bills.sortAmount") },
                        ]}
                      />
                    </div>
                  </FilterCell>
                  <FilterCell label={t("bills.order")}>
                    <ToggleGroup type="single" value={descending ? "desc" : "asc"} onValueChange={(v) => v && setDescending(v === "desc")} aria-label={t("bills.order")} className="w-fit">
                      <ToggleGroupItem value="asc" aria-label={t("bills.ascending")} title={t("bills.ascending")}>
                        <ArrowUpNarrowWide aria-hidden="true" />
                      </ToggleGroupItem>
                      <ToggleGroupItem value="desc" aria-label={t("bills.descending")} title={t("bills.descending")}>
                        <ArrowDownWideNarrow aria-hidden="true" />
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </FilterCell>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </Collapse>
      {list.loading ? <Loading /> : <ErrorAlert error={list.error} />}
      {list.items ? (
        list.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{filtered || tab !== "all" ? t("bills.noMatch") : t("bills.empty")}</p>
        ) : (
          // by due date the server lists what is still to be paid first, then the rest; the rows are grouped by day, as the
          // transactions of Money are (the unpaid by due day, the done ones by the day they were paid), and a divider says where the
          // unpaid ones end (only when both kinds are on the list).
          // by amount the days would be scattered and the order is not split, so it is one list
          <div className="flex flex-col gap-4" data-testid="bill-list">
            {(sort === "due_on" ? splitByDone(list.items) : [{ key: "all", items: list.items }]).map((part, _i, parts) => (
              <div key={part.key} className="flex flex-col gap-4" data-testid={`bill-part-${part.key}`}>
                {parts.length > 1 ? (
                  <h2 className="flex items-center gap-3 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <span>{t(part.key === "open" ? "bills.sectionOpen" : "bills.sectionDone")}</span>
                    <span className="h-px flex-1 bg-border" aria-hidden />
                  </h2>
                ) : null}
                {(sort === "due_on" ? dayGroups(part.items, part.key === "done" ? doneDay : (b) => b.dueOn) : [{ date: "", items: part.items }]).map((group) => (
                  <section key={`${group.date}-${group.items[0]!.id}`} className="flex flex-col gap-1.5" aria-label={group.date ? dayName(group.date, today(), lang, words) : undefined}>
                    {group.date ? <h3 className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{dayName(group.date, today(), lang, words)}</h3> : null}
                    <div className="ui-glass divide-y overflow-hidden rounded-xl border bg-card shadow-(--shadow-card)">
                      {group.items.map((b) => (
                        <BillLine key={b.id} bill={b} flush hideDue={!!group.date && part.key !== "done"} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ))}
          </div>
        )
      ) : null}
      <LoadMore paged={list} />
      {creating ? (
        <BillForm
          onClose={() => setCreating(false)}
          onDone={(b) => {
            reload();
            nav(`/w/${workspace.id}/bills/${b.id}`);
          }}
        />
      ) : null}
    </>
  );
}

/** The day the done bills are grouped by: when they were paid; a bill without a payment (skipped, cancelled) keeps its due day. */
const doneDay = (b: Bill): string => b.lastPaidOn || b.dueOn;

/** A bill is done when nothing is left to pay or it is out of the way (the server lists the others first). */
const isDone = (b: Bill): boolean => b.status === "settled" || b.status === "skipped" || b.status === "cancelled";

/** The unpaid bills and the done ones, in the order of the list; an empty part is left out. */
function splitByDone(items: Bill[]): { key: "open" | "done"; items: Bill[] }[] {
  const open = items.filter((b) => !isDone(b));
  const done = items.filter(isDone);
  return [
    { key: "open" as const, items: open },
    { key: "done" as const, items: done },
  ].filter((p) => p.items.length > 0);
}
