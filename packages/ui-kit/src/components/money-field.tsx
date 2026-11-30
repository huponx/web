import { useEffect, useState } from "react";
import { formatAmount, parseMoney } from "../lib/money";
import { TextField } from "./page-parts";
import type { ComponentProps } from "react";

export interface MoneyFieldProps extends Omit<ComponentProps<typeof TextField>, "value" | "onChange" | "type" | "inputMode"> {
  /** The amount in minor units; null: empty. */
  value: number | null;
  onValueChange: (minor: number | null) => void;
  /** ISO 4217 code: sets the decimals and the suffix. */
  currency: string;
  /** Accept "45k", "1.5tr", "2m". */
  shorthand?: boolean;
  locale?: string;
  /** The message when the text is not an amount. */
  invalidMessage?: string;
}

/**
 * An amount: a numeric keypad on a phone, the currency as a suffix, the shorthand of the money app (45k, 1.5tr), the
 * grouping of the locale once the field is left. The value is an integer of minor units.
 */
export function MoneyField({ value, onValueChange, currency, shorthand, locale, invalidMessage, error, onBlur, ...rest }: MoneyFieldProps) {
  const show = (v: number | null) => (v === null ? "" : formatAmount(v, currency, locale));
  const [text, setText] = useState(show(value));
  const [bad, setBad] = useState(false);
  // a value that changes from outside (a reset, another account) replaces the text
  useEffect(() => {
    const parsed = parseMoney(text, currency, { shorthand, locale });
    const current = parsed.ok ? parsed.minor : null;
    if (current !== value) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, currency]);
  function change(next: string) {
    setText(next);
    if (next.trim() === "") {
      setBad(false);
      onValueChange(null);
      return;
    }
    const p = parseMoney(next, currency, { shorthand, locale });
    setBad(!p.ok);
    if (p.ok) onValueChange(p.minor);
  }
  return (
    <TextField
      {...rest}
      type="text"
      inputMode={currency && /^(VND|JPY|KRW)$/.test(currency) ? "numeric" : "decimal"}
      autoComplete="off"
      value={text}
      placeholder={rest.placeholder ?? (shorthand ? `0 ${currency}` : currency)}
      error={error ?? (bad ? (invalidMessage ?? "Enter an amount.") : undefined)}
      onChange={(e) => change(e.target.value)}
      onBlur={(e) => {
        if (!bad && value !== null) setText(show(value));
        onBlur?.(e);
      }}
      onClear={() => {
        setText("");
        setBad(false);
        onValueChange(null);
      }}
    />
  );
}
