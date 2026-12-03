import { SelectField } from "@huponx/ui-kit";
import { useBill } from "../context";

/** A member of the workspace; with `any` the first option is "everyone" (an empty value, since a select has none). */
export const ANY = "__any";

export function MemberSelect({ label, value, onChange, any, disabled, hideLabel }: { label: string; hideLabel?: boolean; value: string; onChange: (v: string) => void; any?: string; disabled?: boolean }) {
  const { members, memberName } = useBill();
  const options = [...(any ? [{ value: ANY, label: any }] : []), ...members.map((m) => ({ value: m.userId, label: memberName(m.userId) }))];
  return <SelectField label={label} hideLabel={hideLabel} value={value || (any ? ANY : "")} onValueChange={(v) => onChange(v === ANY ? "" : v)} options={options} disabled={disabled} />;
}
