import { Amount, Badge, CategoryIcon } from "@huponx/ui-kit";
import { ArrowDownLeft, ArrowUpRight, Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Bill } from "../billApi";
import { useBill } from "../context";
import { SourceBadge } from "./SourceBadge";
import { StatusBadge } from "./StatusBadge";

/** The line of a bill (`flush`: the row fills the whole width of a card without padding, so its hover covers the card edge to edge): what, who, when it is due, how much is left; it opens the bill. Used by the list, the dashboard and the calendar (which says the day above and so hides the due date). */
export function BillLine({ bill, hideDue = false, flush = false }: { bill: Bill; hideDue?: boolean; flush?: boolean }) {
  const { t } = useTranslation();
  const { workspace, categoryOf, lang, family, memberName, money } = useBill();
  const due = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${bill.dueOn}T00:00:00`));
  const open = bill.status !== "settled" && bill.lifecycle === "active";
  const Icon = bill.direction === "payable" ? ArrowUpRight : ArrowDownLeft;
  return (
    <Link
      to={`/w/${workspace.id}/bills/${bill.id}`}
      className={`flex items-center gap-3 py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 ${flush ? "px-4" : "-mx-2 rounded-md px-2"}`}
      data-testid="bill-line"
    >
      <CategoryIcon category={categoryOf(bill.financeCategoryId)} icon={bill.financeCategoryId ? undefined : Icon} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <span className="truncate">{bill.name}</span>
          {bill.templateId ? <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label={t("bill.recurring")} /> : null}
          {bill.visibility === "personal" ? <Badge variant="outline">{t("visibility.personal")}</Badge> : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <SourceBadge bill={bill} />
          {bill.counterparty ? <span className="max-w-full truncate">{bill.counterparty}</span> : null}
          {hideDue ? null : <span>{t("bill.due", { date: due })}</span>}
          {family && bill.assigneeId ? <span className="truncate">{memberName(bill.assigneeId)}</span> : null}
          {bill.needsAttention > 0 ? <Badge variant="warning">{t("bill.needsAttention")}</Badge> : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-semibold">
          <Amount minor={open ? bill.remaining : bill.amount} currency={bill.currency} kind={bill.direction === "receivable" ? "in" : "out"} />
        </span>
        {open && bill.remaining !== bill.amount ? <span className="text-xs text-muted-foreground">{t("bill.ofTotal", { total: money(bill.amount, bill.currency) })}</span> : null}
        <StatusBadge bill={bill} />
      </div>
    </Link>
  );
}
