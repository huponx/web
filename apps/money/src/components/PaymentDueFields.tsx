import { SwitchRow, TextField } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";

/**
 * The payment due day of a card (1..31, empty = none), the switch that moves a due date on a day off to the next working day, and
 * (with a due day) the day the statement closes with how many days the bank closes it earlier (-) or later (+).
 */
export interface PaymentDue {
  day: string;
  nextBusinessDay: boolean;
  statementDay: string;
  /** -7..7; empty = 0. */
  statementOffset: string;
}
export const emptyPaymentDue = (): PaymentDue => ({ day: "", nextBusinessDay: false, statementDay: "", statementOffset: "" });
const toNumber = (v: string): number => (v.trim() === "" ? 0 : Number(v));
/** The day as a number: 0 when it is empty. */
export const dueDayOf = (d: PaymentDue): number => toNumber(d.day);
export const statementDayOf = (d: PaymentDue): number => (dueDayOf(d) > 0 ? toNumber(d.statementDay) : 0);
export const statementOffsetOf = (d: PaymentDue): number => (statementDayOf(d) > 0 ? toNumber(d.statementOffset) : 0);
const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
export const dueValid = (d: PaymentDue): boolean =>
  (d.day.trim() === "" || inRange(dueDayOf(d), 1, 31)) && (d.day.trim() === "" || d.statementDay.trim() === "" || inRange(toNumber(d.statementDay), 1, 31)) && inRange(toNumber(d.statementOffset), -7, 7);

export function PaymentDueFields({ value, onChange }: { value: PaymentDue; onChange: (v: PaymentDue) => void }) {
  const { t } = useTranslation();
  const hasDue = value.day.trim() !== "";
  // what is typed is judged at once, under the field (the same rules as `dueValid`)
  const dayError = hasDue && !inRange(toNumber(value.day), 1, 31) ? t("accounts.dayInvalid") : undefined;
  const statementError = value.statementDay.trim() !== "" && !inRange(toNumber(value.statementDay), 1, 31) ? t("accounts.dayInvalid") : undefined;
  const offsetError = value.statementOffset.trim() !== "" && !inRange(toNumber(value.statementOffset), -7, 7) ? t("accounts.offsetInvalid") : undefined;
  return (
    <>
      <TextField
        label={t("accounts.paymentDueDay")}
        type="number"
        min={1}
        max={31}
        value={value.day}
        onChange={(e) => onChange({ ...value, day: e.target.value })}
        hint={t("accounts.paymentDueDayHint")}
        error={dayError}
        data-testid="payment-due-day"
      />
      {hasDue ? <SwitchRow label={t("installments.nextBusinessDay")} hint={t("accounts.paymentDueNextBusinessDayHint")} checked={value.nextBusinessDay} onChange={(v) => onChange({ ...value, nextBusinessDay: v })} /> : null}
      {hasDue ? (
        <TextField
          label={t("accounts.statementDay")}
          type="number"
          min={1}
          max={31}
          value={value.statementDay}
          onChange={(e) => onChange({ ...value, statementDay: e.target.value })}
          hint={t("accounts.statementDayHint")}
          error={statementError}
          data-testid="statement-day"
        />
      ) : null}
      {hasDue && value.statementDay.trim() !== "" ? (
        <TextField
          label={t("accounts.statementOffset")}
          type="number"
          min={-7}
          max={7}
          value={value.statementOffset}
          onChange={(e) => onChange({ ...value, statementOffset: e.target.value })}
          hint={t("accounts.statementOffsetHint")}
          error={offsetError}
          data-testid="statement-offset"
        />
      ) : null}
    </>
  );
}
