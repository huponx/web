import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { SwitchRow } from "./switch-row";
import type { SwitchStatus } from "./switch-row";

/** How long the check stays after a save. */
export const SAVED_SHOWN_MS = 1500;

export interface AutoSaveSwitchRowProps {
  label: string;
  hint?: string;
  /** The stored value; the switch follows it when it changes. */
  checked: boolean;
  /** Stores the new value; a rejection puts the switch back and shows the error. */
  onSave: (next: boolean) => Promise<unknown>;
  disabled?: boolean;
  extra?: ReactNode;
}

/** A setting that is stored the moment it is toggled: the switch flips at once, the row shows saving, then saved, or the error. */
export function AutoSaveSwitchRow({ label, hint, checked, onSave, disabled, extra }: AutoSaveSwitchRowProps) {
  const [value, setValue] = useState(checked);
  const [status, setStatus] = useState<SwitchStatus>("idle");
  const [error, setError] = useState<unknown>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(true);

  useEffect(() => setValue(checked), [checked]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const change = async (next: boolean) => {
    const previous = value;
    clearTimeout(timer.current);
    setValue(next);
    setStatus("saving");
    try {
      await onSave(next);
      if (!mounted.current) return;
      setError(undefined);
      setStatus("saved");
      timer.current = setTimeout(() => setStatus("idle"), SAVED_SHOWN_MS);
    } catch (err) {
      if (!mounted.current) return;
      setValue(previous);
      setError(err);
      setStatus("idle");
    }
  };

  return <SwitchRow label={label} hint={hint} checked={value} onChange={(on) => void change(on)} disabled={disabled || status === "saving"} extra={extra} status={status} error={error} />;
}
