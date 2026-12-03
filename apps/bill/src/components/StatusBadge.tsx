import { Badge } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import type { Bill } from "../billApi";
import { badgeOf } from "../lib/status";

/** The display status of a bill (the server derives it); a settled bill the supplier waived says so. */
export function StatusBadge({ bill }: { bill: Pick<Bill, "status" | "waived"> }) {
  const { t } = useTranslation();
  return (
    <Badge variant={badgeOf(bill.status)} className={bill.status === "upcoming" ? "border-foreground/20 bg-foreground/10" : undefined} data-testid="status-badge" data-status={bill.status}>
      {bill.status === "settled" && bill.waived ? t("status.waived") : t(`status.${bill.status}`)}
    </Badge>
  );
}
