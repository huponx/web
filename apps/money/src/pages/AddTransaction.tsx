import { PageTitle, useToast } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { TransactionForm } from "../components/TransactionForm";
import type { FormKind } from "../components/TransactionForm";
import { useFinanceContext } from "../context";

/** The full page of the form (the quick add is the same form in a sheet): Add Transaction and Transfer. */
export function AddTransaction({ kind }: { kind: FormKind }) {
  const { t } = useTranslation();
  const { workspace, money, canWrite } = useFinanceContext();
  const toast = useToast();
  const go = useNavigate();
  if (!canWrite) return <p className="text-sm text-muted-foreground">{t("common.notAllowed")}</p>;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageTitle description={kind === "transfer" ? t("transfer.hint") : undefined}>{kind === "transfer" ? t("nav.transfer") : t("nav.add")}</PageTitle>
      <div>
        <TransactionForm
          key={kind}
          initialKind={kind}
          another
          onSaved={(tx, _k, undo) => toast.show(t("form.saved", { amount: money(tx.amount, tx.currency) }), undo)}
          onClose={() => go(`/w/${workspace.id}/transactions`)}
        />
      </div>
    </div>
  );
}
