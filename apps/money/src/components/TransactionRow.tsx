import { Badge, cn, Amount, CategoryIcon } from "@huponx/ui-kit";
import { ArrowLeftRight, ArrowRight, CalendarClock, Layers, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { Transaction } from "../finance";

/**
 * The line of a transaction: what, where, who, how much; used by the list, the dashboard and the account history.
 * `flush`: the row fills the whole width of its card (no padding in the card) and the hover covers it, actions included, edge to edge.
 */
export function TransactionLine({ tx, actions, hideDate, today, onOpen, flush = false }: { tx: Transaction; actions?: React.ReactNode; hideDate?: boolean; today?: string; onOpen?: () => void; flush?: boolean }) {
  const { t, i18n } = useTranslation();
  const { categoryName, categoryOf, accountName, memberName, family, money, today: workspaceToday } = useFinanceContext();
  const planned = tx.status === "planned" && !tx.voided;
  const overdue = planned && tx.occurredOn < (today ?? workspaceToday());
  const day = new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: "numeric", month: "short" }).format(new Date(tx.occurredOn));
  const note = tx.debtPaymentId ? t("transactions.debtPaymentNote", { name: tx.debtCounterparty }) : tx.note;
  const kind = tx.type === "income" || tx.type === "refund" ? "in" : tx.type === "expense" ? "out" : "neutral";
  const title =
    tx.type === "transfer" ? (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate">{tx.maskedFrom ? t("common.privateAccount") : accountName(tx.fromAccountId)}</span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate">{tx.maskedTo ? t("common.privateAccount") : accountName(tx.toAccountId)}</span>
      </span>
    ) : tx.splits.length > 1 ? (
      <span className="truncate">{t("transactions.categories", { count: tx.splits.length })}</span>
    ) : (
      <span className="truncate">{tx.splits[0] ? categoryName(tx.splits[0].categoryId) : "—"}</span>
    );
  const first = tx.splits[0] && categoryOf(tx.splits[0].categoryId);
  const lead = tx.type === "transfer" ? <CategoryIcon icon={ArrowLeftRight} size="md" /> : tx.splits.length > 1 ? <CategoryIcon icon={Layers} size="md" /> : <CategoryIcon category={first} size="md" />;
  return (
    <div className={cn("flex items-center gap-3 py-2.5", flush && "px-4", flush && onOpen && "hover:bg-accent/50", tx.voided && "opacity-50")} data-testid="tx-line">
      <div
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3",
          onOpen && (flush ? "cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" : "-mx-2 cursor-pointer rounded-md px-2 hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none"),
        )}
        {...(onOpen
          ? {
              role: "button",
              tabIndex: 0,
              onClick: onOpen,
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onOpen();
                }
              },
            }
          : {})}
      >
        {lead}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
            {title}
            {tx.type === "refund" ? (
              <Badge variant="success" className="gap-1">
                <Undo2 className="size-3.5" aria-hidden="true" />
                {t("transactions.refund")}
              </Badge>
            ) : null}
            {planned ? (
              <Badge variant="secondary" className="gap-1" data-testid="planned-badge">
                <CalendarClock className="size-3.5" aria-hidden="true" />
                <span className="max-sm:sr-only">{t("transactions.planned")}</span>
              </Badge>
            ) : null}
            {overdue ? (
              <Badge variant="warning" data-testid="overdue-badge">
                {t("transactions.overdue")}
              </Badge>
            ) : null}
            {tx.voided ? <Badge>{t("transactions.voided")}</Badge> : null}
          </div>
          {note ? <div className="truncate text-xs text-muted-foreground">{note}</div> : null}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {hideDate ? null : <span className="shrink-0">{day}</span>}
            {tx.type !== "transfer" ? <span className="max-w-full truncate">{accountName(tx.accountId)}</span> : null}
            {/* always on a line of its own: it wraps on a narrow row and must not do so on some rows only */}
            {family ? <span className="basis-full truncate">{t("transactions.by", { name: memberName(tx.paidBy) })}</span> : null}
            {tx.type === "transfer" && tx.fee > 0 ? <span className="shrink-0">{t("transactions.fee", { amount: money(tx.fee, tx.currency) })}</span> : null}
            {tx.refunded > 0 ? <span className="shrink-0">{t("transactions.refunded", { done: money(tx.refunded, tx.currency), total: money(tx.amount, tx.currency) })}</span> : null}
          </div>
        </div>
        <Amount minor={tx.amount} currency={tx.currency} kind={kind} className="shrink-0 text-sm font-semibold" />
      </div>
      {actions}
    </div>
  );
}
