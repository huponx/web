import {
  Badge,
  Button,
  Card,
  CardContent,
  cn,
  ErrorAlert,
  LoadMore,
  Loading,
  MonthPicker,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  StickyBar,
  Tabs,
  TabsList,
  TabsTrigger,
  TextField,
  ToggleGroup,
  ToggleGroupItem,
  useLoad,
  usePaged,
} from "@huponx/ui-kit";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CalendarDays, Plus, Repeat, SlidersHorizontal, Tag, User, X } from "lucide-react";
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

/** One filter of the sheet on a phone, with its label above. */
function SheetField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span aria-hidden="true" className="text-sm font-medium">
        {label}
      </span>
      {children}
    </div>
  );
}

/** A filter that is on, written out, with the button that turns it off. */
function FilterChip({ icon, label, removeLabel, onRemove, tone }: { icon: ReactNode; label: string; removeLabel: string; onRemove: () => void; tone?: "warn" }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-xs font-semibold", tone === "warn" ? "bg-warning/15 text-warning-foreground" : "bg-primary/10 text-primary")}>
      <span aria-hidden="true" className="shrink-0 [&>svg]:size-3.5">
        {icon}
      </span>
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        title={removeLabel}
        className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

/** The bills the person may see, by tab, search, category, member, month and sort. */
export function Bills() {
  const { t } = useTranslation();
  const { api, workspace, canWrite, family, tick, reload, lang, categories, today, memberName } = useBill();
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
  // everything that narrows the list, the recurring bill of the link included
  const clearAll = () => {
    clearFilters();
    if (templateId) nav(`/w/${workspace.id}/bills`);
  };
  const activeFilters = [query, direction, categoryId, memberId, month].filter(Boolean).length;
  const activeCount = activeFilters + (templateId ? 1 : 0);
  const templateName = useLoad(() => (templateId ? api.template(templateId).then((x) => x.name) : Promise.resolve("")), [api, templateId]);
  const monthLabel = month ? new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" }).format(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1)) : "";
  const templateChip = templateId ? (
    <FilterChip tone="warn" icon={<Repeat />} label={t("bills.templateChip", { name: templateName.data || t("bills.thisTemplate") })} removeLabel={t("bills.showAll")} onRemove={() => nav(`/w/${workspace.id}/bills`)} />
  ) : null;
  const searchField = <TextField hideLabel label={t("bills.search")} type="search" placeholder={t("bills.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />;
  const directionField = (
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
  );
  const categoryField = (
    <SelectField
      hideLabel
      label={t("bills.category")}
      value={categoryId || ANY}
      onValueChange={(v) => setCategoryId(v === ANY ? "" : v)}
      options={[{ value: ANY, label: t("bills.allCategories") }, ...categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name }))]}
    />
  );
  const memberField = <MemberSelect hideLabel label={t("bills.member")} value={memberId} onChange={setMemberId} any={t("bills.allMembers")} />;
  const monthField = <MonthPicker value={month} onChange={setMonth} locale={lang} placeholder={t("bills.anyMonth")} aria-label={t("bills.month")} />;
  const sortControls = (
    <>
      {wide ? (
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          {t("bills.sort")}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 md:w-44 md:flex-none">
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
      <ToggleGroup type="single" value={descending ? "desc" : "asc"} onValueChange={(v) => v && setDescending(v === "desc")} aria-label={t("bills.order")} className="w-fit">
        <ToggleGroupItem value="asc" aria-label={t("bills.ascending")} title={t("bills.ascending")}>
          <ArrowUpNarrowWide aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="desc" aria-label={t("bills.descending")} title={t("bills.descending")}>
          <ArrowDownWideNarrow aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>
    </>
  );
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
        {/* the tabs and the sort are two ways to see the list, so they share a row on a wide screen */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="max-md:w-full">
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
          {wide ? <div className="ml-auto flex items-center gap-2">{sortControls}</div> : null}
        </div>
        {wide ? null : (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">{searchField}</div>
            <Button type="button" variant="outline" size="default" aria-expanded={showFilters} onClick={() => setShowFilters((o) => !o)} data-testid="toggle-filters" aria-label={t("bills.filters")}>
              <SlidersHorizontal aria-hidden="true" />
              {activeCount > 0 ? <Badge>{activeCount}</Badge> : null}
            </Button>
          </div>
        )}
      </StickyBar>
      {wide ? (
        <Card>
          <CardContent className="flex flex-col gap-3">
            {/* one row of equal boxes: the month is a box like the others (its grid opens below it), so turning it on moves nothing */}
            <div className={cn("grid gap-2", family ? "grid-cols-5" : "grid-cols-4")}>
              {searchField}
              {directionField}
              {categoryField}
              {family ? memberField : null}
              {monthField}
            </div>
            {filtered ? (
              <div className="flex flex-wrap items-center gap-2" data-testid="active-filters">
                {templateChip}
                <Button variant="ghost" size="sm" onClick={clearAll}>
                  <X aria-hidden="true" />
                  {t("bills.clearFilters")}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : filtered ? (
        // what is on stays in sight on a phone, and one tap on its chip turns it off
        <div className="flex flex-wrap items-center gap-2" data-testid="active-filters">
          {templateChip}
          {direction ? <FilterChip icon={<Tag />} label={direction === "payable" ? t("direction.payable") : t("direction.receivable")} removeLabel={t("bills.removeFilter", { name: t("bills.direction") })} onRemove={() => setDirection("")} /> : null}
          {categoryId ? <FilterChip icon={<Tag />} label={categories.find((c) => c.id === categoryId)?.name ?? ""} removeLabel={t("bills.removeFilter", { name: t("bills.category") })} onRemove={() => setCategoryId("")} /> : null}
          {memberId ? <FilterChip icon={<User />} label={memberName(memberId)} removeLabel={t("bills.removeFilter", { name: t("bills.member") })} onRemove={() => setMemberId("")} /> : null}
          {month ? <FilterChip icon={<CalendarDays />} label={monthLabel} removeLabel={t("bills.removeFilter", { name: t("bills.month") })} onRemove={() => setMonth("")} /> : null}
        </div>
      ) : null}
      {wide ? null : (
        <ResponsiveDialog open={showFilters} onOpenChange={setShowFilters} title={t("bills.filters")}>
          <SheetField label={t("bills.sort")}>
            <div className="flex items-center gap-2">{sortControls}</div>
          </SheetField>
          <SheetField label={t("bills.direction")}>{directionField}</SheetField>
          <SheetField label={t("bills.category")}>{categoryField}</SheetField>
          {family ? <SheetField label={t("bills.member")}>{memberField}</SheetField> : null}
          <SheetField label={t("bills.month")}>{monthField}</SheetField>
          <div className="flex items-center justify-between gap-2 pt-1">
            {filtered ? (
              <Button variant="ghost" onClick={clearAll}>
                <X aria-hidden="true" />
                {t("bills.clearFilters")}
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => setShowFilters(false)}>{t("bills.done")}</Button>
          </div>
        </ResponsiveDialog>
      )}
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
