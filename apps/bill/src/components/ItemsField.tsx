import { Amount, Button, CategoryIcon, colourClasses, MoneyField, newKey, SelectField, TextField } from "@huponx/ui-kit";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Direction } from "../billApi";
import { useBill } from "../context";
import { draftAmount, draftTotal, MAX_ITEMS, quantityOf } from "../lib/items";
import type { ItemDraft } from "../lib/items";

export const newItem = (): ItemDraft => ({ key: newKey(), name: "", unit: null, quantity: "1", categoryId: "" });

const DEFAULT = "default";

/** The line items of a bill or a template, one receipt line each (name, unit × quantity, category, amount); a tap opens the line to edit it. The caller keeps the drafts. */
export function ItemsField({ value, onChange, direction, currency, locale }: { value: ItemDraft[]; onChange: (items: ItemDraft[]) => void; direction: Direction; currency: string; locale?: string }) {
  const { t } = useTranslation();
  const { categories, categoryName } = useBill();
  // a new line opens to be filled in; the others stay as one line
  const [open, setOpen] = useState<string | null>(null);
  const kind = direction === "receivable" ? "income" : "expense";
  const options = [{ value: DEFAULT, label: t("items.categoryDefault") }, ...categories.filter((c) => !c.archived && c.kind === kind && !c.protected).map((c) => ({ value: c.id, label: c.name }))];
  const set = (key: string, patch: Partial<ItemDraft>) => onChange(value.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const add = () => {
    const d = newItem();
    onChange([...value, d]);
    setOpen(d.key);
  };
  return (
    <div className="flex flex-col gap-2" data-testid="items-field">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{t("items.title")}</span>
        {value.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            {value.length} / {MAX_ITEMS}
          </span>
        ) : null}
      </div>
      {value.length === 0 ? <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">{t("items.hint")}</p> : null}
      {value.length > 0 ? (
        <ul className="divide-y rounded-xl border bg-muted/30 px-3">
          {value.map((d, i) => {
            const n = i + 1;
            const isOpen = open === d.key;
            const q = quantityOf(d.quantity) ?? 1;
            const cat = categories.find((c) => c.id === d.categoryId);
            const bad = d.quantity !== "" && quantityOf(d.quantity) === null;
            const incomplete = !d.name.trim() || !d.unit || bad;
            return (
              <li key={d.key} data-testid="item-row" data-open={isOpen}>
                <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : d.key)}>
                  <span className={d.name.trim() ? "break-words font-medium" : "text-muted-foreground"}>{d.name.trim() || t("items.untitled")}</span>
                  <Amount minor={draftAmount(d)} currency={currency} className="font-semibold tabular-nums" />
                  <span className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                    {cat ? (
                      // tinted with the colour of the category, as its chip is
                      <span className={`inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 font-medium ${colourClasses(cat)}`}>
                        <CategoryIcon category={cat} className="size-4 rounded-full bg-transparent" />
                        {categoryName(cat.id)}
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-3 py-1">{t("items.categoryDefault")}</span>
                    )}
                    {q > 1 && d.unit ? <span>{t("items.times", { unit: new Intl.NumberFormat(locale).format(d.unit), count: q })}</span> : null}
                    {incomplete ? <span className="text-destructive">{t("items.incomplete")}</span> : null}
                  </span>
                </button>
                {isOpen ? (
                  <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-end gap-3 pb-3">
                    <TextField
                      label={t("items.name")}
                      aria-label={t("items.nameFor", { n })}
                      placeholder={t("items.namePlaceholder")}
                      value={d.name}
                      onChange={(e) => set(d.key, { name: e.target.value })}
                      maxLength={200}
                      autoComplete="off"
                      autoFocus
                    />
                    <TextField
                      label={t("items.quantity")}
                      aria-label={t("items.quantityFor", { n })}
                      inputMode="numeric"
                      value={d.quantity}
                      onChange={(e) => set(d.key, { quantity: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                      error={bad ? t("items.invalid") : undefined}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground"
                      onClick={() => {
                        onChange(value.filter((x) => x.key !== d.key));
                        setOpen(null);
                      }}
                      aria-label={t("items.remove", { n })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                    <div className="col-span-full">
                      <MoneyField label={t("items.unit")} aria-label={t("items.unitFor", { n })} value={d.unit} onValueChange={(v) => set(d.key, { unit: v })} currency={currency} shorthand locale={locale} invalidMessage={t("common.invalidAmount")} />
                    </div>
                    <div className="col-span-full">
                      <SelectField label={t("category.label")} aria-label={t("items.categoryOf", { name: d.name || n })} value={d.categoryId || DEFAULT} onValueChange={(v) => set(d.key, { categoryId: v === DEFAULT ? "" : v })} options={options} />
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" size="sm" variant="outline" onClick={add} disabled={value.length >= MAX_ITEMS}>
          <Plus aria-hidden="true" />
          {t("items.add")}
        </Button>
        {value.length > 0 ? (
          <span className="flex items-center gap-2 text-sm font-medium" data-testid="items-total">
            {t("items.total")}
            <Amount minor={draftTotal(value)} currency={currency} className="text-base font-semibold tabular-nums" />
          </span>
        ) : null}
      </div>
      {value.length >= MAX_ITEMS ? <p className="text-xs text-muted-foreground">{t("items.limit", { max: MAX_ITEMS })}</p> : null}
    </div>
  );
}
