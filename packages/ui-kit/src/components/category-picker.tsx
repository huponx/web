import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { categoryNames } from "../lib/category-name";
import { cn } from "../lib/cn";
import { CategoryIcon } from "./category-icon";
import { TextField } from "./page-parts";
import { ResponsiveDialog } from "./responsive-dialog";
import { Button } from "./ui/button";

/** What the picker reads of a category (the `Category` of finance-client fits). */
export interface CategoryOption {
  id: string;
  name: string;
  defaultName: string;
  names: Record<string, string>;
  systemNames?: Record<string, string>;
  systemKey?: string;
  icon?: string;
  colour?: string;
}

/** The texts of the picker; the kit has no i18n, the app passes them translated (English is the default). */
export interface CategoryPickerLabels {
  /** Accessible name of the group of chips. */
  category: string;
  /** Title of the dialog with the whole list. */
  choose: string;
  search: string;
  noMatch: string;
  /** The button that opens the whole list: how many categories are not shown as chips. */
  more: (count: number) => string;
}

export const defaultCategoryPickerLabels: CategoryPickerLabels = {
  category: "Category",
  choose: "Choose a category",
  search: "Search categories",
  noMatch: "No category matches.",
  more: (count) => `More (${count})`,
};

/** How many chips the form shows: the ones the user uses most come first (the server orders them), the rest are in the picker. */
export const CHIP_LIMIT = 8;

const chip = (on: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
    on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
  );

/** The full list with a search box: for a workspace with many categories, which the form must not try to show all at once. */
function Picker({ categories, value, onPick, onClose, labels }: { categories: CategoryOption[]; value: string; onPick: (id: string) => void; onClose: () => void; labels: CategoryPickerLabels }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? categories.filter((c) => categoryNames(c).some((x) => x.includes(n))) : categories;
  }, [categories, q]);
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={labels.choose}>
      <TextField label={labels.search} hideLabel type="search" placeholder={labels.search} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <ul className="-mx-2 flex max-h-[50dvh] flex-col gap-0.5 overflow-y-auto" data-testid="category-list">
        {shown.length === 0 ? <li className="px-2 py-6 text-center text-sm text-muted-foreground">{labels.noMatch}</li> : null}
        {shown.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => {
                onPick(c.id);
                onClose();
              }}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <CategoryIcon category={c} />
              <span className="flex-1 truncate">{c.name}</span>
              {c.id === value ? <Check className="size-4 text-success" aria-hidden="true" /> : null}
            </button>
          </li>
        ))}
      </ul>
    </ResponsiveDialog>
  );
}

export interface CategoryPickerProps {
  categories: CategoryOption[];
  value: string;
  onChange: (id: string) => void;
  labels?: Partial<CategoryPickerLabels>;
}

/** One tap on a chip for the few categories in use; "More" opens the whole list with a search. The chosen one is always visible. */
export function CategoryChips({ categories, value, onChange, labels: given }: CategoryPickerProps) {
  const labels = { ...defaultCategoryPickerLabels, ...given };
  const [open, setOpen] = useState(false);
  const overflow = categories.length > CHIP_LIMIT;
  let visible = overflow ? categories.slice(0, CHIP_LIMIT) : categories;
  const chosen = categories.find((c) => c.id === value);
  // a category chosen from the full list that is not among the first chips takes the place of the last chip
  if (overflow && chosen && !visible.some((c) => c.id === value)) visible = [...visible.slice(0, CHIP_LIMIT - 1), chosen];
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={labels.category}>
        {visible.map((c) => (
          <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(value === c.id ? "" : c.id)} className={chip(value === c.id)}>
            {/* on the filled chip the 15% tint of the icon sinks into it: give the tile the opaque colour of the chip text (the page background is transparent in some styles) */}
            <CategoryIcon category={c} className={value === c.id ? "bg-primary-foreground" : undefined} />
            {c.name}
          </button>
        ))}
        {overflow ? (
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setOpen(true)} data-testid="more-categories">
            <Search aria-hidden="true" />
            {labels.more(categories.length - CHIP_LIMIT)}
          </Button>
        ) : null}
      </div>
      {open ? <Picker categories={categories} value={value} onPick={onChange} onClose={() => setOpen(false)} labels={labels} /> : null}
    </>
  );
}
