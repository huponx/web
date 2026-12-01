import { ResponsiveDialog, useToast } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import { TransactionForm } from "./TransactionForm";
import type { FormKind } from "./TransactionForm";

export interface QuickAddProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialKind?: FormKind;
}

/** The sheet over the current page (a dialog on a desktop, a bottom sheet on a phone): add and stay where you were. */
export function QuickAdd({ open, onOpenChange, initialKind }: QuickAddProps) {
  const { t } = useTranslation();
  const { money, quickKind } = useFinanceContext();
  const toast = useToast();
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={t("form.quickTitle")}>
      <TransactionForm
        key={open ? "open" : "closed"}
        compact
        another
        initialKind={initialKind ?? quickKind}
        onClose={() => onOpenChange(false)}
        onSaved={(tx, _kind, undo) => toast.show(t("form.saved", { amount: money(tx.amount, tx.currency) }), undo)}
      />
    </ResponsiveDialog>
  );
}
