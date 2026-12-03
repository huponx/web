import {
  ActionLabel,
  Actions,
  Badge,
  cn,
  ROW_ACTION,
  Button,
  DataTable,
  ErrorAlert,
  Loading,
  MoneyField,
  PageTitle,
  ResponsiveDialog,
  SelectField,
  StatCard,
  StatGrid,
  TextField,
  tone,
  useAction,
  useConfirm,
  useLoad,
  formatDate,
  Amount,
} from "@huponx/ui-kit";
import { Ban, Scale, Wallet } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { GoalUseField, goalUseInput, NO_GOAL, SavingsUseLines } from "../components/GoalUseField";
import type { GoalUseDraft } from "../components/GoalUseField";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Debt } from "../finance";
import { statusVariant } from "./Debts";

function PaymentDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload, money } = useFinanceContext();
  const act = useAction();
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite && a.currency === debt.currency);
  const [accountId, setAccountId] = useState(usable.find((a) => a.id === debt.accountId)?.id ?? usable[0]?.id ?? "");
  const [principal, setPrincipal] = useState<number | null>(null);
  const [interest, setInterest] = useState<number | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [note, setNote] = useState("");
  // the goal whose money pays a debt I owe (optional); the money of a goal never pays what I am owed
  const [use, setUse] = useState<GoalUseDraft>(NO_GOAL);
  const [key] = useState(newKey);
  const total = (principal ?? 0) + (interest ?? 0) + (fee ?? 0);
  const over = (principal ?? 0) > debt.outstanding;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (total <= 0 || over || !accountId) return;
    if (
      await act.run(() =>
        api.recordPayment(debt.id, { key, accountId, date: new Date().toISOString().slice(0, 10), principal: principal ?? 0, interest: interest ?? 0, fee: fee ?? 0, note, savingsUse: debt.kind === "borrow" ? goalUseInput(use) : undefined }),
      )
    ) {
      reload();
      onClose();
    }
  }
  const lang = i18n.resolvedLanguage;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.pay")} description={debt.kind === "lend" ? t("debts.collectHint") : t("debts.repayHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
        <MoneyField label={t("debts.principal")} value={principal} onValueChange={setPrincipal} currency={debt.currency} shorthand locale={lang} error={over ? t("debts.overpay", { amount: money(debt.outstanding, debt.currency) }) : undefined} />
        <Button type="button" variant="outline" size="sm" className="self-end" onClick={() => setPrincipal(debt.outstanding)}>
          {t("debts.payAll")}
        </Button>
        <MoneyField label={t("debts.interest")} value={interest} onValueChange={setInterest} currency={debt.currency} shorthand locale={lang} />
        <MoneyField label={t("debts.fee")} value={fee} onValueChange={setFee} currency={debt.currency} shorthand locale={lang} />
        <GoalUseField accountId={accountId} currency={debt.currency} cost={total > 0 ? total : null} value={use} onChange={setUse} hidden={debt.kind !== "borrow"} />
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <p role="status" className="text-sm font-medium">
          {t("debts.total", { amount: money(total, debt.currency) })}
        </p>
        <Actions>
          <Button type="submit" busy={act.busy} disabled={total <= 0 || over || !accountId}>
            {t("debts.pay")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

function AdjustDebtDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, reload } = useFinanceContext();
  const act = useAction();
  const [raise, setRaise] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !reason.trim()) return;
    if (await act.run(() => api.adjustDebt(debt.id, key, raise ? amount : -amount, reason.trim()))) {
      reload();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.adjust")} description={t("debts.adjustHint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <div className="flex gap-2">
          <Button type="button" variant={raise ? "default" : "outline"} size="sm" onClick={() => setRaise(true)}>
            {t("debts.raise")}
          </Button>
          <Button type="button" variant={!raise ? "default" : "outline"} size="sm" onClick={() => setRaise(false)}>
            {t("debts.lower")}
          </Button>
        </div>
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={debt.currency} shorthand locale={i18n.resolvedLanguage} />
        <TextField label={t("accounts.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || !reason.trim()}>
            {t("debts.adjust")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** One debt: where it stands, its payments (principal + interest + fee), and what can be done with it. */
export function DebtDetail() {
  const { debtId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { api, tick, reload, workspace, canWrite, money } = useFinanceContext();
  const nav = useNavigate();
  const d = useLoad(() => api.debt(debtId), [api, debtId, tick]);
  const pays = useLoad(() => api.payments(debtId), [api, debtId, tick]);
  const [dialog, setDialog] = useState<"pay" | "adjust">();
  const act = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm({ title: t("common.confirmTitle"), confirm: t("common.confirm"), cancel: t("common.cancel"), close: t("common.close") });
  if (d.loading) return <Loading />;
  if (!d.data) return <ErrorAlert error={d.error} />;
  const debt = d.data;
  const open = debt.status === "open" || debt.status === "overdue";
  async function voidDebt() {
    if (!(await confirm({ message: t("debts.voidConfirm") }))) return;
    if (await act.run(() => api.voidDebt(debt.id))) {
      reload();
      nav(`/w/${workspace.id}/debts?kind=${debt.kind}`);
    }
  }
  async function voidPay(id: string) {
    if (!(await confirm({ message: t("debts.voidPaymentConfirm") }))) return;
    if (await act.run(() => api.voidPayment(id))) reload();
  }
  return (
    <>
      {confirmDialog}
      {dialog === "pay" ? <PaymentDialog debt={debt} onClose={() => setDialog(undefined)} /> : null}
      {dialog === "adjust" ? <AdjustDebtDialog debt={debt} onClose={() => setDialog(undefined)} /> : null}
      <PageTitle
        description={debt.kind === "lend" ? t("debts.receivable") : t("debts.payable")}
        actions={
          <>
            <div className="flex items-center gap-2">
              <Badge variant={statusVariant(debt.status)}>{t(`debts.status.${debt.status}`)}</Badge>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/w/${workspace.id}/debts?kind=${debt.kind}`}>{t("common.back")}</Link>
              </Button>
            </div>
          </>
        }
      >
        {debt.counterparty}
      </PageTitle>
      <ErrorAlert error={act.error} />
      <StatGrid>
        {[
          [t("debts.originalLabel"), debt.principal + debt.paidBefore],
          ...(debt.paidBefore > 0 ? [[debt.kind === "lend" ? t("debts.collectedBefore") : t("debts.paidBefore"), debt.paidBefore]] : []),
          [t("debts.principalPaid"), debt.principalPaid],
          [t("debts.outstandingLabel"), debt.outstanding],
          [debt.kind === "lend" ? t("debts.interestReceived") : t("debts.interestPaid"), debt.interest + debt.fee],
        ].map(([label, v]) => (
          <StatCard key={label as string} label={label as string}>
            <Amount minor={v as number} currency={debt.currency} />
          </StatCard>
        ))}
      </StatGrid>
      {canWrite && debt.status !== "voided" ? (
        <Actions>
          {open ? (
            <Button className={ROW_ACTION} title={t("debts.pay")} onClick={() => setDialog("pay")} data-testid="record-payment">
              <ActionLabel icon={Wallet}>{t("debts.pay")}</ActionLabel>
            </Button>
          ) : null}
          <Button variant="outline" className={ROW_ACTION} title={t("debts.adjust")} onClick={() => setDialog("adjust")}>
            <ActionLabel icon={Scale}>{t("debts.adjust")}</ActionLabel>
          </Button>
          <Button variant="ghost" className={cn(tone.danger, ROW_ACTION)} title={t("debts.void")} onClick={() => void voidDebt()}>
            <ActionLabel icon={Ban}>{t("debts.void")}</ActionLabel>
          </Button>
        </Actions>
      ) : null}
      <h2 className="text-lg font-semibold">{t("debts.payments")}</h2>
      <ErrorAlert error={pays.error} />
      <DataTable
        empty={t("debts.noPayments")}
        rows={pays.data ?? []}
        rowKey={(p) => p.id}
        columns={[
          {
            header: t("form.date"),
            cell: (p) => (
              <div className={p.voided ? "line-through opacity-60" : undefined}>
                {formatDate(p.paidOn, i18n.resolvedLanguage)}
                {/* a phone has no room for three more columns: the parts of the payment go under the date */}
                <div className="text-xs text-muted-foreground sm:hidden">
                  {[
                    [t("debts.principal"), p.principal],
                    [t("debts.interest"), p.interest],
                    [t("debts.fee"), p.fee],
                  ]
                    .filter(([, v]) => (v as number) > 0)
                    .map(([label, v]) => (
                      <div key={label as string}>{`${label as string} ${money(v as number, debt.currency)}`}</div>
                    ))}
                </div>
                <SavingsUseLines uses={p.savingsUses} currency={debt.currency} className="text-xs text-muted-foreground" />
              </div>
            ),
          },
          { header: t("debts.principal"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.principal, debt.currency) },
          { header: t("debts.interest"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.interest, debt.currency) },
          { header: t("debts.fee"), className: "hidden text-right sm:table-cell", cell: (p) => money(p.fee, debt.currency) },
          { header: t("debts.totalLabel"), className: "text-right font-medium", cell: (p) => money(p.total, debt.currency) },
          {
            header: <span className="sr-only">{t("common.actions")}</span>,
            className: "text-right",
            cell: (p) =>
              canWrite && !p.voided ? (
                <Button variant="ghost" size="sm" className={cn(tone.danger, ROW_ACTION)} title={t("debts.voidPayment")} onClick={() => void voidPay(p.id)}>
                  <ActionLabel icon={Ban}>{t("debts.voidPayment")}</ActionLabel>
                </Button>
              ) : p.voided ? (
                <Badge>{t("transactions.voided")}</Badge>
              ) : null,
          },
        ]}
      />
    </>
  );
}
