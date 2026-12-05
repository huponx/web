import { useEffect, useId, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ErrorAlert } from "./page-parts";
import { ResponsiveDialog } from "./responsive-dialog";

export interface TypeToConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What is about to happen and what it costs. */
  description: string;
  /** What the user must type to switch the confirm button on (compared exactly). */
  phrase: string;
  /** Label of the field, e.g. `Type RESET to confirm`. */
  inputLabel: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  busy?: boolean;
  /** The error of the last try (shown above the buttons). */
  error?: unknown;
}

/**
 * The confirmation of an action that cannot be undone and is bigger than a yes/no question: the button that goes on is
 * off until the user types `phrase`. The server checks the phrase too; this only keeps a stray click from sending it.
 * The field is empty every time the dialog opens.
 */
export function TypeToConfirmDialog({ open, onOpenChange, title, description, phrase, inputLabel, confirmLabel, cancelLabel, onConfirm, busy, error }: TypeToConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const id = useId();
  useEffect(() => {
    if (open) setTyped("");
  }, [open]);
  const ok = typed === phrase;
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)} title={title} description={description}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok && !busy) onConfirm();
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor={id} className="text-sm font-medium">
            {inputLabel}
          </label>
          <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
        </div>
        <ErrorAlert error={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant="destructive" disabled={!ok} busy={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  );
}
