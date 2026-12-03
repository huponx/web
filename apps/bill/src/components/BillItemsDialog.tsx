import { Actions, Button, ErrorAlert, newKey, ResponsiveDialog, useAction, useToast } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Bill } from "../billApi";
import { useBill } from "../context";
import { draftsInvalid, draftsOf, inputsOf } from "../lib/items";
import { ItemsField } from "./ItemsField";

/** Edits the line items of a bill that no payment has touched; the amount follows their total. */
export function BillItemsDialog({ bill, onClose, onDone }: { bill: Bill; onClose: () => void; onDone: (b: Bill) => void }) {
  const { t, i18n } = useTranslation();
  const { api } = useBill();
  const toast = useToast();
  const act = useAction();
  const [key] = useState(newKey);
  const [items, setItems] = useState(() => draftsOf(bill.items, newKey));
  const invalid = items.length === 0 || draftsInvalid(items);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid) return;
    const r = await act.run(() => api.updateBillItems(bill.id, bill.version, key, inputsOf(items)));
    if (r) {
      toast.show(t("items.saved"));
      onDone(r);
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={t("items.editTitle")} description={t("items.hint")}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <ItemsField value={items} onChange={setItems} direction={bill.direction} currency={bill.currency} locale={i18n.resolvedLanguage} />
        <Actions>
          <Button type="submit" busy={act.busy} disabled={invalid}>
            {t("common.save")}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
