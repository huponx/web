import { SelectField } from "@huponx/ui-kit";
import { useTranslation } from "react-i18next";
import { useBill } from "../context";

/** The value of "no account": a select has no empty value. */
const NONE = "__none";

/** A Finance account the person can pay from (not archived, can write), or none; the label says the currency so accounts of different currencies are told apart. */
export function AccountField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (id: string) => void }) {
  const { t } = useTranslation();
  const { accounts } = useBill();
  const usable = accounts.filter((a) => !a.archived && a.canWrite);
  return (
    <SelectField
      label={label}
      hint={hint}
      value={value && usable.some((a) => a.id === value) ? value : NONE}
      onValueChange={(v) => onChange(v === NONE ? "" : v)}
      options={[{ value: NONE, label: t("payment.notLinked") }, ...usable.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency}` }))]}
    />
  );
}
