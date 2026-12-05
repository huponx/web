import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { formatCompactMoneyWithCurrency, formatMoney } from "../lib/money";

interface MoneyFormat {
  /** The language the amounts are written in. */
  locale?: string;
  /** The currency of an amount that does not say its own: the default of the workspace, the account, the shop. */
  currency?: string;
}

const Context = createContext<MoneyFormat>({});

/** The language and the default currency of the amounts below it, so a screen does not pass them to every `Amount`. */
export function MoneyFormatProvider({ locale, currency, children }: MoneyFormat & { children: ReactNode }) {
  const value = useMemo(() => ({ locale, currency }), [locale, currency]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

function useCurrency(own?: string): { currency: string; locale?: string } {
  const f = useContext(Context);
  const currency = own ?? f.currency;
  if (!currency) throw new Error("an amount needs a currency: pass one, or put a MoneyFormatProvider above it");
  return { currency, locale: f.locale };
}

/** An amount in the colour of what it is: money in, money out, or neutral. */
export function Amount({
  minor,
  currency,
  kind,
  compact,
  className,
}: {
  minor: number;
  currency?: string;
  kind?: "in" | "out" | "neutral";
  /** Written short ("805,8N ₫"), for a `FitText` that has no room for the whole. */ compact?: boolean;
  className?: string;
}) {
  const f = useCurrency(currency);
  return (
    <span className={cn("tabular-nums", kind === "in" && "text-success-ink", kind === "out" && "text-destructive", className)}>
      {kind === "in" ? "+" : kind === "out" ? "−" : ""}
      {(compact ? formatCompactMoneyWithCurrency : formatMoney)(minor, f.currency, f.locale)}
    </span>
  );
}

/** A list of amounts per currency, never summed: the default currency first, the others by code. */
export function PerCurrency({ list, compact, className }: { list: { currency: string; amount: number }[]; compact?: boolean; className?: string }) {
  const format = compact ? formatCompactMoneyWithCurrency : formatMoney;
  const f = useCurrency();
  const sorted = [...list].sort((a, b) => (a.currency === f.currency ? -1 : b.currency === f.currency ? 1 : a.currency.localeCompare(b.currency)));
  if (sorted.length === 0) return <span className={cn("tabular-nums", className)}>{format(0, f.currency, f.locale)}</span>;
  return (
    <span className={cn("flex flex-col tabular-nums", className)}>
      {sorted.map((m) => (
        <span key={m.currency}>{format(m.amount, m.currency, f.locale)}</span>
      ))}
    </span>
  );
}
