import { Actions, Alert, Badge, Button, ErrorAlert, newKey, useAction, useConfirm } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { Bill, Operation, Payment, ReviewItem } from "../billApi";
import { useBill } from "../context";
import { reasonText } from "../lib/errors";
import { useConfirmLabels } from "../lib/useConfirmLabels";

/** A payment that Finance put back (or that is missing there) and Bill could not take back by itself: accept it again or reject it. */
function ReviewPayment({ bill, payment, onChanged }: { bill: Bill; payment: Payment; onChanged: () => void }) {
  const { t } = useTranslation();
  const { api, money, canWrite } = useBill();
  const act = useAction();
  const { confirm, dialog } = useConfirm(useConfirmLabels());
  async function resolve(decision: "accept" | "reject") {
    if (decision === "reject" && !(await confirm({ message: t("review.rejectConfirm") }))) return;
    const r = await act.run(() => api.resolvePayment(payment.id, newKey(), decision));
    if (r) onChanged();
  }
  return (
    <div className="flex flex-col gap-2" data-testid="review-payment">
      <ErrorAlert error={act.error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5 text-sm">
          <span className="font-medium">{t("review.paymentOf", { amount: money(payment.amount, bill.currency), name: bill.name })}</span>
          <span className="text-muted-foreground">{t(`review.reason.${payment.reviewReason}`)}</span>
        </div>
        {canWrite && bill.canWrite ? (
          <Actions>
            <Button size="sm" variant="outline" busy={act.busy} onClick={() => void resolve("reject")}>
              {t("review.reject")}
            </Button>
            <Button size="sm" busy={act.busy} onClick={() => void resolve("accept")}>
              {t("review.accept")}
            </Button>
          </Actions>
        ) : null}
      </div>
      {dialog}
    </div>
  );
}

/** A payment operation that did not finish: Finance did not answer in time (reconciliation) or refused. The user retries from the bill with the same key. */
export function OperationNote({ bill, operation }: { bill: Bill; operation: Operation }) {
  const { t, i18n } = useTranslation();
  const { money } = useBill();
  const detail = operation.error ? reasonText(i18n, operation.errorReason, operation.error) : "";
  return (
    <div className="flex flex-col gap-0.5 text-sm" data-testid="review-operation" data-status={operation.status}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t("review.operationOf", { amount: money(operation.amount, bill.currency), name: bill.name })}</span>
        <Badge variant={operation.status === "FAILED" ? "destructive" : "warning"}>{t(`operation.${operation.status}`)}</Badge>
      </div>
      <span className="text-muted-foreground">{t(`operation.hint.${operation.status}`)}</span>
      {detail ? <span className="text-muted-foreground">{detail}</span> : null}
    </div>
  );
}

/** The things that need a decision: payments in review and operations to settle. Nothing when there are none. */
export function ReviewList({ items, onChanged, link }: { items: ReviewItem[]; onChanged: () => void; link?: boolean }) {
  const { t } = useTranslation();
  const { workspace } = useBill();
  if (items.length === 0) return null;
  return (
    <Alert variant="warning" className="items-start" data-testid="needs-attention">
      <div className="flex w-full flex-col gap-3">
        <span className="font-medium">{t("review.title", { count: items.length })}</span>
        <ul className="flex flex-col gap-3">
          {items.map((i, n) => (
            <li key={i.payment?.id ?? i.operation?.id ?? n} className="flex flex-col gap-1">
              {i.payment ? <ReviewPayment bill={i.bill} payment={i.payment} onChanged={onChanged} /> : i.operation ? <OperationNote bill={i.bill} operation={i.operation} /> : null}
              {link ? (
                <Link to={`/w/${workspace.id}/bills/${i.bill.id}`} className="w-fit text-xs underline-offset-4 hover:underline">
                  {t("review.open")}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </Alert>
  );
}
