import { formatDate, Actions, Badge, Button, Card, CardContent, DatePicker, ErrorAlert, LoadMore, Loading, MoneyField, PageTitle, Progress, ResponsiveDialog, SelectField, Tabs, TabsList, TabsTrigger, TextField, ToggleGroup, ToggleGroupItem, useAction, useLoad, usePaged, PerCurrency } from "@huponx/ui-kit";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useFinanceContext } from "../context";
import { newKey } from "../finance";
import type { Debt, DebtKind } from "../finance";

const today = () => new Date().toISOString().slice(0, 10);

export const statusVariant = (s: Debt["status"]) => (s === "overdue" ? "destructive" : s === "settled" ? "success" : s === "voided" ? "secondary" : "warning");

function NewDebt({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { api, accounts, reload } = useFinanceContext();
  const act = useAction();
  const usable = accounts.filter((a) => !a.archived && !a.liability && a.canWrite);
  const [kind, setKind] = useState<DebtKind>("lend");
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState(usable[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [key] = useState(newKey);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !who.trim() || !accountId) return;
    if (await act.run(() => api.createDebt({ key, kind, counterparty: who.trim(), amount, accountId, date, due, note }))) {
      reload();
      onClose();
    }
  }
  const cur = accounts.find((a) => a.id === accountId)?.currency;
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("debts.new")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <ToggleGroup type="single" value={kind} onValueChange={(v) => v && setKind(v as DebtKind)} aria-label={t("debts.kind")} className="self-start">
          <ToggleGroupItem value="lend" className="h-8 w-auto px-3 text-sm">{t("debts.lend")}</ToggleGroupItem>
          <ToggleGroupItem value="borrow" className="h-8 w-auto px-3 text-sm">{t("debts.borrow")}</ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{kind === "lend" ? t("debts.lendHint") : t("debts.borrowHint")}</p>
        <TextField label={t("debts.counterparty")} value={who} onChange={(e) => setWho(e.target.value)} maxLength={100} required autoFocus />
        <MoneyField label={t("form.amount")} value={amount} onValueChange={setAmount} currency={cur ?? "VND"} shorthand locale={i18n.resolvedLanguage} />
        <SelectField label={t("form.account")} value={accountId} onValueChange={setAccountId} options={usable.map((a) => ({ value: a.id, label: a.name }))} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("form.date")}</span>
          <DatePicker value={date} onChange={(v) => setDate(v || date)} locale={i18n.resolvedLanguage} clearable={false} aria-label={t("form.date")} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("debts.due")}</span>
          <DatePicker value={due} onChange={(v) => setDue(v)} locale={i18n.resolvedLanguage} clearable={true} aria-label={t("debts.due")} />
        </div>
        <TextField label={t("form.note")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={!amount || !who.trim() || !accountId}>
            {t("common.create")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}

/** Money lent to and borrowed from people, with their payments. A bank loan is not here: a credit card is an account. */
export function Debts() {
  const { t, i18n } = useTranslation();
  const { api, workspace, tick, money, canWrite } = useFinanceContext();
  const [kind, setKind] = useState<DebtKind>("lend");
  const [creating, setCreating] = useState(false);
  const paged = usePaged((tok) => api.debts(kind, tok), [api, kind, tick]);
  // the totals of the service cover every open debt, the list only the pages loaded
  const all = useLoad(() => api.debts(kind, ""), [api, kind, tick]);
  const totals = all.data ? (kind === "lend" ? all.data.receivables : all.data.payables) : undefined;
  return (
    <>
      <PageTitle description={t("debts.hint")}
        actions={
          <>
            {canWrite ? (
              <Button onClick={() => setCreating(true)} data-testid="new-debt">
                <Plus aria-hidden="true" />
                {t("debts.new")}
              </Button>
            ) : null}
          </>
        }
      >
        {t("nav.debts")}
      </PageTitle>
      {creating ? <NewDebt onClose={() => setCreating(false)} /> : null}
      <Tabs value={kind} onValueChange={(v) => setKind(v as DebtKind)}>
        <TabsList>
          <TabsTrigger value="lend">{t("debts.receivable")}</TabsTrigger>
          <TabsTrigger value="borrow">{t("debts.payable")}</TabsTrigger>
        </TabsList>
      </Tabs>
      {totals ? <p className="text-sm text-muted-foreground">{t("debts.outstanding")}: <PerCurrency list={totals} className="inline font-medium text-foreground" /></p> : null}
      {paged.loading ? <Loading /> : <ErrorAlert error={paged.error} />}
      {paged.items && paged.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("debts.empty")}</p> : null}
      <div className="flex flex-col gap-3">
        {paged.items?.map((d) => (
          <Card key={d.id}>
            <CardContent className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Link to={`/w/${workspace.id}/debts/${d.id}`} className="truncate font-medium hover:underline">
                  {d.counterparty}
                </Link>
                <Badge variant={statusVariant(d.status)}>{t(`debts.status.${d.status}`)}</Badge>
              </div>
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>{t("debts.original", { amount: money(d.principal, d.currency) })}</span>
                <span className="font-medium text-foreground tabular-nums">{money(d.outstanding, d.currency)}</span>
              </div>
              <Progress value={d.principal ? ((d.principal - Math.min(d.principal, d.outstanding)) / d.principal) * 100 : 0} tone="success" aria-label={t("debts.paidShare")} className="h-1.5" />
              {d.dueOn ? <span className="text-xs text-muted-foreground">{t("debts.dueOn", { date: formatDate(d.dueOn, i18n.resolvedLanguage) })}</span> : null}
            </CardContent>
          </Card>
        ))}
      </div>
      <LoadMore paged={paged} />
    </>
  );
}
