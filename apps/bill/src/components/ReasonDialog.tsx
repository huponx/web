import { Actions, Button, ErrorAlert, newKey, ResponsiveDialog, TextAreaField, useAction } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";

/** Asks for a reason, then runs the action (cancel a bill, void a payment, reverse a discount). Closes when the action succeeded. */
export function ReasonDialog({
  title,
  description,
  submit,
  destructive,
  required = true,
  onClose,
  onDone,
  run,
}: {
  title: string;
  description?: string;
  /** The label of the button that does it. */
  submit: string;
  destructive?: boolean;
  required?: boolean;
  onClose: () => void;
  onDone: () => void;
  /** `key` is the idempotency key of this dialog: the same on a retry. */
  run: (reason: string, key: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const act = useAction();
  const [reason, setReason] = useState("");
  const [key] = useState(newKey);
  async function go(e: FormEvent) {
    e.preventDefault();
    if (required && !reason.trim()) return;
    const r = await act.run(() => run(reason.trim(), key).then(() => true));
    if (r) {
      onDone();
      onClose();
    }
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => !o && onClose()} title={title} description={description}>
      <form onSubmit={(e) => void go(e)} className="flex flex-col gap-4">
        <ErrorAlert error={act.error} />
        <TextAreaField label={t("common.reason")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required={required} />
        <Actions>
          <Button type="submit" variant={destructive ? "destructive" : "default"} busy={act.busy} disabled={required && !reason.trim()}>
            {submit}
          </Button>
        </Actions>
      </form>
    </ResponsiveDialog>
  );
}
