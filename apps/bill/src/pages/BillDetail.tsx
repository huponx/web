import { Actions, Amount, Badge, Button, Card, CardContent, CardHeader, CardTitle, ErrorAlert, Loading, newKey, PageTitle, StatCard, StatGrid, tone, useAction, useConfirm, useLoad, useToast } from "@huponx/ui-kit";
import { Ban, Pencil, Percent, SkipForward, Undo2, Wallet } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Link, useParams } from "react-router-dom";
import type { Adjustment, Bill, BillDetail as Detail, Payment } from "../billApi";
import { itemsTotal } from "../lib/items";
import { AdjustDialog } from "../components/AdjustDialog";
import { BillForm } from "../components/BillForm";
import { BillItemsDialog } from "../components/BillItemsDialog";
import { PaymentDialog } from "../components/PaymentDialog";
import { ReasonDialog } from "../components/ReasonDialog";
import { OperationNote, ReviewList } from "../components/ReviewList";
import { SourceBadge } from "../components/SourceBadge";
import { StatusBadge } from "../components/StatusBadge";
import { useBill } from "../context";
import { operationNeedsAttention } from "../lib/status";
import { useConfirmLabels } from "../lib/useConfirmLabels";

type Event = { at: string; kind: "payment"; payment: Payment } | { at: string; kind: "adjustment"; adjustment: Adjustment };

/** A bill-level discount or surcharge that nothing reversed: the ones that can be changed or taken back. */
const changeable = (a: Adjustment) => !a.paymentId && !a.reversed && a.type !== "reversal" && (a.type === "discount_percent" || a.type === "discount_fixed" || a.type === "surcharge");

function PaymentEntry({ payment, bill, canAct, onVoid }: { payment: Payment; bill: Bill; canAct: boolean; onVoid: (p: Payment) => void }) {
  const { t } = useTranslation();
  const { money, accountName, lang } = useBill();
  const day = new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(`${payment.paidOn}T00:00:00`));
  return (
    <li className="flex flex-col gap-1 py-3" data-testid="timeline-payment" data-state={payment.state}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {t("timeline.payment", { amount: money(payment.amount, bill.currency) })}
            {payment.state === "voided" ? <Badge variant="secondary">{t("timeline.voided")}</Badge> : null}
            {payment.reviewReason ? <Badge variant="warning">{t("timeline.inReview")}</Badge> : null}
          </span>
          <span className="text-xs text-muted-foreground">
            {[day, t(`method.${payment.method}`, { defaultValue: payment.method }), payment.accountId ? accountName(payment.accountId) : t("payment.notLinked"), payment.reference].filter(Boolean).join(" · ")}
          </span>
          {payment.discount > 0 ? <span className="text-xs text-muted-foreground">{t("timeline.withDiscount", { amount: money(payment.discount, bill.currency) })}</span> : null}
          {payment.state === "voided" && payment.voidReason ? <span className="text-xs text-muted-foreground">{t(`timeline.voidReason.${payment.voidReason}`)}</span> : null}
          {payment.reviewReason ? <span className="text-xs text-muted-foreground">{t(`review.reason.${payment.reviewReason}`)}</span> : null}
        </div>
        {canAct && payment.state === "valid" ? (
          <Button size="sm" variant="outline" className={tone.revert} onClick={() => onVoid(payment)} aria-label={t("timeline.voidFor", { amount: money(payment.amount, bill.currency) })}>
            <Undo2 aria-hidden="true" />
            {t("timeline.void")}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/** The reason of an adjustment: the code the system wrote in words (the two of a recurring bill say what the origin already says), else what the user typed. */
const ORIGIN_SAYS = new Set(["template_default", "template_reprice"]);
const SYSTEM_REASONS = new Set(["items_changed", "payment_restored", "payment_discount", "payment_voided"]);
function reasonText(reason: string, t: TFunction): string {
  if (ORIGIN_SAYS.has(reason)) return "";
  return SYSTEM_REASONS.has(reason) ? t(`adjustmentReason.${reason}`) : reason;
}

function AdjustmentEntry({ adjustment: a, bill, canAct, onChange, onReverse }: { adjustment: Adjustment; bill: Bill; canAct: boolean; onChange: (a: Adjustment) => void; onReverse: (a: Adjustment) => void }) {
  const { t } = useTranslation();
  const { money } = useBill();
  const level = a.paymentId ? t("timeline.paymentLevel") : t("timeline.billLevel");
  return (
    <li className="flex flex-col gap-1 py-3" data-testid="timeline-adjustment" data-type={a.type}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {t(`adjustmentType.${a.type}`)}
            {a.type === "discount_percent" ? ` (${a.percentBp / 100}%)` : ""}
            <span className={a.delta < 0 ? "tabular-nums text-success-ink" : "tabular-nums text-destructive"}>
              {a.delta > 0 ? "+" : ""}
              {money(a.delta, bill.currency)}
            </span>
            {a.provisional ? <Badge variant="outline">{t("timeline.provisional")}</Badge> : null}
            {a.supersededAt ? <Badge variant="secondary">{t("timeline.superseded")}</Badge> : null}
            {a.reversed ? <Badge variant="secondary">{t("timeline.reversed")}</Badge> : null}
          </span>
          <span className="text-xs text-muted-foreground">{[level, t(`adjustmentOrigin.${a.origin}`), reasonText(a.reason, t)].filter(Boolean).join(" · ")}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{t("timeline.fromTo", { from: money(a.oldAmount, bill.currency), to: money(a.newAmount, bill.currency) })}</span>
        </div>
        {canAct && changeable(a) ? (
          <Actions>
            {a.type !== "surcharge" ? (
              <Button size="sm" variant="outline" onClick={() => onChange(a)} aria-label={t("timeline.changeFor", { type: t(`adjustmentType.${a.type}`) })}>
                {t("timeline.change")}
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => onReverse(a)} aria-label={t("timeline.reverseFor", { type: t(`adjustmentType.${a.type}`) })}>
              {t("timeline.reverse")}
            </Button>
          </Actions>
        ) : null}
      </div>
    </li>
  );
}

/** One bill: what is owed and paid, the timeline of its payments and adjustments, and what the person may do with it. */
export function BillDetailPage() {
  const { t } = useTranslation();
  const { billId = "" } = useParams();
  const ctx = useBill();
  const { api, workspace, canWrite, reload, tick, memberName, categoryName, money, lang } = ctx;
  const d = useLoad(() => api.bill(billId), [api, billId, tick]);
  const toast = useToast();
  const act = useAction();
  const { confirm, dialog } = useConfirm(useConfirmLabels());
  const [dialogOf, setDialogOf] = useState<"edit" | "items" | "pay" | "adjust" | "cancel" | undefined>();
  const [voiding, setVoiding] = useState<Payment>();
  const [changing, setChanging] = useState<Adjustment>();
  const [reversing, setReversing] = useState<Adjustment>();
  if (d.loading) return <Loading />;
  if (!d.data) return <ErrorAlert error={d.error} />;
  const { bill, payments, adjustments, operations } = d.data as Detail;
  const done = () => {
    d.reload();
    reload();
  };
  const canAct = canWrite && bill.canWrite;
  const active = bill.lifecycle === "active";
  const open = active && bill.status !== "settled";
  const validPayments = payments.filter((p) => p.state === "valid");
  const events: Event[] = [...payments.map((payment): Event => ({ at: payment.createdAt, kind: "payment", payment })), ...adjustments.map((adjustment): Event => ({ at: adjustment.createdAt, kind: "adjustment", adjustment }))].sort((a, b) =>
    b.at.localeCompare(a.at),
  );
  const reviews = [
    ...payments.filter((p) => p.reviewReason).map((payment) => ({ bill, payment })),
    // a payment that Finance refused is history once a later one went through: only the newer failures are still news
    ...operations.filter((o) => operationNeedsAttention(o.status) && !(o.status === "FAILED" && operations.some((c) => c.status === "COMPLETED" && c.createdAt > o.createdAt))).map((operation) => ({ bill, operation })),
  ];
  // the items are locked once money moved or is moving: then only an adjustment changes the amount
  const canEditItems = canAct && active && validPayments.length === 0 && operations.every((o) => !(o.status === "PENDING" || o.status === "FINANCE_POSTED" || o.status === "RECONCILIATION_REQUIRED"));
  const itemsSum = itemsTotal(bill.items);
  const inFlight = operations.filter((o) => o.status === "PENDING" || o.status === "FINANCE_POSTED");
  async function skip(undo: boolean) {
    const r = await act.run(() => api.skipBill(bill.id, bill.version, newKey(), undo));
    if (r) {
      toast.show(undo ? t("bill.unskipped") : t("bill.skipped"));
      done();
    }
  }
  async function askSkip() {
    if (await confirm({ message: t("bill.skipConfirm"), confirmLabel: t("bill.skip"), destructive: false })) await skip(false);
  }
  const actions =
    canAct && bill.lifecycle !== "cancelled" ? (
      <Actions className="justify-end" data-testid="bill-actions">
        <Button variant="outline" className={tone.edit} onClick={() => setDialogOf("edit")} aria-label={t("bill.edit")} title={t("bill.edit")}>
          <Pencil aria-hidden="true" />
          <span className="hidden sm:inline">{t("bill.edit")}</span>
        </Button>
        {open && bill.remaining > 0 ? (
          <Button onClick={() => setDialogOf("pay")} aria-label={bill.direction === "receivable" ? t("bill.markCollected") : t("bill.markPaid")} title={bill.direction === "receivable" ? t("bill.markCollected") : t("bill.markPaid")}>
            <Wallet aria-hidden="true" />
            <span className="hidden sm:inline">{bill.direction === "receivable" ? t("bill.markCollected") : t("bill.markPaid")}</span>
          </Button>
        ) : null}
        {open ? (
          <Button variant="outline" onClick={() => setDialogOf("adjust")} aria-label={t("bill.adjust")} title={t("bill.adjust")}>
            <Percent aria-hidden="true" />
            <span className="hidden sm:inline">{t("bill.adjust")}</span>
          </Button>
        ) : null}
        {bill.lifecycle === "skipped" ? (
          <Button variant="outline" className={tone.revert} busy={act.busy} onClick={() => void skip(true)} aria-label={t("bill.unskip")} title={t("bill.unskip")}>
            <Undo2 aria-hidden="true" />
            <span className="hidden sm:inline">{t("bill.unskip")}</span>
          </Button>
        ) : active && validPayments.length === 0 ? (
          <Button variant="outline" busy={act.busy} onClick={() => void askSkip()} aria-label={t("bill.skip")} title={t("bill.skip")}>
            <SkipForward aria-hidden="true" />
            <span className="hidden sm:inline">{t("bill.skip")}</span>
          </Button>
        ) : null}
        {validPayments.length === 0 ? (
          <Button variant="outline" className={tone.danger} onClick={() => setDialogOf("cancel")} aria-label={t("bill.cancel")} title={t("bill.cancel")}>
            <Ban aria-hidden="true" />
            <span className="hidden sm:inline">{t("bill.cancel")}</span>
          </Button>
        ) : null}
      </Actions>
    ) : null;
  const fmt = (v: string) => (v ? new Intl.DateTimeFormat(lang, { dateStyle: "long" }).format(new Date(`${v}T00:00:00`)) : "—");
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: t("bill.direction"), value: t(`direction.${bill.direction}`) },
    ...(bill.counterparty ? [{ label: t("bill.counterparty"), value: bill.counterparty }] : []),
    { label: t("category.label"), value: bill.items.length > 0 ? t("items.multipleCategories") : categoryName(bill.financeCategoryId) },
    { label: t("bill.issuedOn"), value: fmt(bill.issuedOn) },
    { label: t("bill.dueOn"), value: fmt(bill.dueOn) },
    ...(bill.templateId ? [{ label: t("bill.period"), value: fmt(bill.periodOn) }] : []),
    { label: t("bill.owner"), value: memberName(bill.ownerId) },
    ...(bill.assigneeId ? [{ label: t("bill.assignee"), value: memberName(bill.assigneeId) }] : []),
    { label: t("form.visibility"), value: t(`visibility.${bill.visibility}`) },
    ...(bill.note ? [{ label: t("form.note"), value: bill.note }] : []),
    ...(bill.cancelReason ? [{ label: t("bill.cancelReason"), value: bill.cancelReason }] : []),
  ];
  return (
    <>
      <PageTitle
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge bill={bill} />
            <SourceBadge bill={bill} />
            {bill.templateId ? (
              <Link to={`/w/${workspace.id}/bills?template=${bill.templateId}`} className="underline-offset-4 hover:underline">
                {t("bill.otherPeriods")}
              </Link>
            ) : null}
          </span>
        }
      >
        {bill.name}
      </PageTitle>
      <ErrorAlert error={act.error ?? d.error} />
      <ReviewList items={reviews} onChanged={done} />
      {inFlight.map((o) => (
        <OperationNote key={o.id} bill={bill} operation={o} />
      ))}
      <StatGrid columns={4}>
        <StatCard label={t("bill.amount")} compact={<Amount minor={bill.amount} currency={bill.currency} compact />}>
          <Amount minor={bill.amount} currency={bill.currency} />
        </StatCard>
        <StatCard label={bill.direction === "receivable" ? t("bill.collected") : t("bill.paid")} compact={<Amount minor={bill.paid} currency={bill.currency} compact />}>
          <Amount minor={bill.paid} currency={bill.currency} />
        </StatCard>
        <StatCard label={t("bill.remaining")} compact={<Amount minor={Math.max(0, bill.remaining)} currency={bill.currency} compact />}>
          <Amount minor={Math.max(0, bill.remaining)} currency={bill.currency} />
        </StatCard>
        <StatCard label={t("bill.discount")} compact={<Amount minor={bill.discount} currency={bill.currency} compact />}>
          <Amount minor={bill.discount} currency={bill.currency} />
        </StatCard>
      </StatGrid>
      {actions}
      {bill.expected !== bill.amount ? <p className="text-xs text-muted-foreground">{t("bill.expectedWas", { amount: money(bill.expected, bill.currency) })}</p> : null}
      {bill.items.length > 0 ? (
        <Card data-testid="bill-items">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle>{t("items.title")}</CardTitle>
            {canEditItems ? (
              <Button size="sm" variant="outline" className={tone.edit} onClick={() => setDialogOf("items")}>
                <Pencil aria-hidden="true" />
                {t("items.edit")}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <ul className="divide-y text-sm">
              {bill.items.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-4 py-2" data-testid="bill-item">
                  <span className="flex min-w-0 flex-col">
                    <span className="break-words">{i.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[i.quantity > 1 ? t("items.times", { unit: money(i.unit, bill.currency), count: i.quantity }) : "", i.financeCategoryId ? categoryName(i.financeCategoryId) : ""].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Amount minor={i.amount} currency={bill.currency} className="shrink-0 tabular-nums" />
                </li>
              ))}
            </ul>
            {itemsSum !== bill.amount ? (
              <p className="text-xs text-muted-foreground" data-testid="items-adjusted">
                {t("items.adjusted", { items: money(itemsSum, bill.currency), delta: money(bill.amount - itemsSum, bill.currency), amount: money(bill.amount, bill.currency) })}
              </p>
            ) : null}
            {!canEditItems && canAct && active ? <p className="text-xs text-muted-foreground">{t("items.locked")}</p> : null}
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("bill.info")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-2 text-sm" data-testid="bill-info">
            {rows.map((r) => (
              <div key={r.label} className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">{r.label}</dt>
                <dd className="min-w-0 break-words text-right">{r.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("timeline.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("timeline.empty")}</p>
          ) : (
            <ul className="divide-y" data-testid="timeline">
              {events.map((e) =>
                e.kind === "payment" ? (
                  <PaymentEntry key={e.payment.id} payment={e.payment} bill={bill} canAct={canAct && bill.lifecycle !== "cancelled"} onVoid={setVoiding} />
                ) : (
                  <AdjustmentEntry key={e.adjustment.id} adjustment={e.adjustment} bill={bill} canAct={canAct && active} onChange={setChanging} onReverse={setReversing} />
                ),
              )}
            </ul>
          )}
        </CardContent>
      </Card>
      {dialog}
      {dialogOf === "edit" ? <BillForm bill={bill} onClose={() => setDialogOf(undefined)} onDone={done} /> : null}
      {dialogOf === "items" ? <BillItemsDialog bill={bill} onClose={() => setDialogOf(undefined)} onDone={done} /> : null}
      {dialogOf === "pay" ? <PaymentDialog bill={bill} onClose={() => setDialogOf(undefined)} onDone={done} /> : null}
      {dialogOf === "adjust" ? <AdjustDialog bill={bill} onClose={() => setDialogOf(undefined)} onDone={done} /> : null}
      {changing ? <AdjustDialog bill={bill} replaces={changing} onClose={() => setChanging(undefined)} onDone={done} /> : null}
      {dialogOf === "cancel" ? (
        <ReasonDialog
          title={t("bill.cancelTitle")}
          description={t("bill.cancelHint")}
          submit={t("bill.cancel")}
          destructive
          onClose={() => setDialogOf(undefined)}
          onDone={done}
          run={(reason, key) => api.cancelBill(bill.id, bill.version, key, reason)}
        />
      ) : null}
      {voiding ? (
        <ReasonDialog title={t("timeline.voidTitle")} description={t("timeline.voidHint")} submit={t("timeline.void")} destructive onClose={() => setVoiding(undefined)} onDone={done} run={(reason, key) => api.voidPayment(voiding.id, key, reason)} />
      ) : null}
      {reversing ? (
        <ReasonDialog
          title={t("timeline.reverseTitle")}
          description={t("timeline.reverseHint")}
          submit={t("timeline.reverse")}
          onClose={() => setReversing(undefined)}
          onDone={done}
          run={(reason, key) => api.reverseAdjustment(reversing.id, bill.version, key, reason)}
        />
      ) : null}
    </>
  );
}
