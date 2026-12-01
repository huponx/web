import { useId } from "react";
import type { ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { useBusySpinner } from "../hooks/useBusySpinner";
import { cn } from "../lib/cn";
import { useUiMessages } from "./messages";
import { ErrorAlert } from "./page-parts";
import { Switch } from "./ui/switch";

export type SwitchStatus = "idle" | "saving" | "saved";

export interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  /** Shown under the hint (a badge saying why the switch is locked, for example). */
  extra?: ReactNode;
  /** The state of a switch that saves at once: a spinner while saving, then a check that fades out. */
  status?: SwitchStatus;
  /** Why the last save failed; shown under the hint. */
  error?: unknown;
}

/** A setting that is on or off: the name and what it does on the left, the switch on the right. */
export function SwitchRow({ label, hint, checked, onChange, disabled, extra, status = "idle", error }: SwitchRowProps) {
  const id = useId();
  const m = useUiMessages();
  const spinner = useBusySpinner(status === "saving");
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col">
        <span id={id} className="text-sm font-medium">
          {label}
        </span>
        {hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
        {extra}
        <ErrorAlert error={error} className="mt-2" />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="flex size-4 items-center justify-center" aria-hidden="true">
          {spinner ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
          <Check className={cn("size-4 text-green-600 transition-opacity duration-500 motion-reduce:transition-none", status === "saved" && !spinner ? "opacity-100" : "hidden opacity-0")} />
        </span>
        <span role="status" className="sr-only">
          {status === "saving" ? m.saving : status === "saved" ? m.saved : ""}
        </span>
        <Switch checked={checked} onCheckedChange={onChange} aria-labelledby={id} disabled={disabled} />
      </div>
    </div>
  );
}
