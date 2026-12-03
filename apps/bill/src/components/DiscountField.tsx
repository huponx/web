import { MoneyField, TextField, ToggleGroup, ToggleGroupItem } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import type { Discount, DiscountKind } from "../billApi";
import { parsePercent, percentText } from "../lib/discount";

/** What the person typed for a discount: none, a fixed amount, or a percent (as text, so "2." can be typed). */
export interface DiscountDraft {
  kind: "none" | DiscountKind;
  fixed: number | null;
  percent: string;
}

export const noDiscount: DiscountDraft = { kind: "none", fixed: null, percent: "" };

/** The discount a draft stands for; undefined when none, or when it is not valid yet. */
export function discountOfDraft(d: DiscountDraft): Discount | undefined {
  if (d.kind === "fixed") return d.fixed && d.fixed > 0 ? { kind: "fixed", value: d.fixed } : undefined;
  if (d.kind === "percent") {
    const bp = parsePercent(d.percent);
    return bp ? { kind: "percent", value: bp } : undefined;
  }
  return undefined;
}

export function draftOf(d: Discount | undefined): DiscountDraft {
  if (!d) return noDiscount;
  return d.kind === "fixed" ? { kind: "fixed", fixed: d.value, percent: "" } : { kind: "percent", fixed: null, percent: percentText(d.value) };
}

/** A draft that was typed and is not a discount (a percent out of range): the form must not send "no discount" for it. */
export const draftInvalid = (d: DiscountDraft): boolean => (d.kind === "fixed" ? !d.fixed || d.fixed <= 0 : d.kind === "percent" ? parsePercent(d.percent) === null : false);

/** The discount input of a payment and of a template: none, fixed or percent. The preview is the caller's (it knows the base). */
export function DiscountField({ value, onChange, currency, locale, allowNone = true }: { value: DiscountDraft; onChange: (d: DiscountDraft) => void; currency: string; locale?: string; allowNone?: boolean }) {
  const { t } = useTranslation();
  const kinds: DiscountDraft["kind"][] = allowNone ? ["none", "fixed", "percent"] : ["fixed", "percent"];
  return (
    <div className="flex flex-col gap-3" data-testid="discount-field">
      <span className="text-sm font-medium">{t("discount.title")}</span>
      <ToggleGroup type="single" value={value.kind} onValueChange={(v) => v && onChange({ ...value, kind: v as DiscountDraft["kind"] })} aria-label={t("discount.title")} className="w-full sm:w-fit">
        {kinds.map((k) => (
          <ToggleGroupItem key={k} value={k} className="h-8 w-auto flex-1 px-3 text-sm sm:flex-none">
            {t(`discount.kind.${k}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {value.kind === "fixed" ? (
        <MoneyField label={t("discount.fixedAmount")} value={value.fixed} onValueChange={(v) => onChange({ ...value, fixed: v })} currency={currency} shorthand locale={locale} invalidMessage={t("common.invalidAmount")} />
      ) : null}
      {value.kind === "percent" ? (
        <TextField
          label={t("discount.percent")}
          hint={t("discount.percentHint")}
          inputMode="decimal"
          autoComplete="off"
          value={value.percent}
          onChange={(e) => onChange({ ...value, percent: e.target.value })}
          error={value.percent !== "" && parsePercent(value.percent) === null ? t("discount.percentInvalid") : undefined}
        />
      ) : null}
    </div>
  );
}
