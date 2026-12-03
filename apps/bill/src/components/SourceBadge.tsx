import { Badge } from "@huponx/ui-kit";
import { Plug } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Bill } from "../billApi";

/** "From EVN": the bill was imported from a linked account (nothing for a bill made by hand or by a recurring bill). */
export function SourceBadge({ bill }: { bill: Pick<Bill, "source" | "sourceLabel"> }) {
  const { t } = useTranslation();
  if (bill.source !== "integration") return null;
  return (
    <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/10" data-testid="source-badge">
      <Plug className="size-3 text-primary" aria-hidden="true" />
      {bill.sourceLabel ? t("bill.fromProvider", { name: bill.sourceLabel }) : t("bill.fromLinked")}
    </Badge>
  );
}
