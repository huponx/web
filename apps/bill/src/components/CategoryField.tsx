import { CategoryChips } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import type { Direction } from "../billApi";
import { useBill } from "../context";

/** The category chips of the Finance categories of the kind a direction uses (expense for payable, income for receivable); a protected or archived one is not offered. */
export function CategoryField({ direction, value, onChange, all }: { direction?: Direction; value: string; onChange: (id: string) => void; /** A filter: every kind, protected ones too (an old bill may carry one). */ all?: boolean }) {
  const { t } = useTranslation();
  const { categories } = useBill();
  const kind = direction === "receivable" ? "income" : "expense";
  const shown = categories.filter((c) => !c.archived && (all ? true : c.kind === kind && !c.protected));
  const labels = {
    category: t("category.label"),
    choose: t("category.choose"),
    search: t("category.search"),
    noMatch: t("category.noMatch"),
    more: (count: number) => t("category.more", { count }),
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t("category.label")}</span>
      <CategoryChips categories={shown} value={value} onChange={onChange} labels={labels} />
    </div>
  );
}
