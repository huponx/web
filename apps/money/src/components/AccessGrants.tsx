import { SelectField } from "@huponx/ui-kit";
import type { Member } from "@huponx/workspace-client";
import { useTranslation } from "react-i18next";

export type GrantLevel = "view" | "write" | "";

/** One choice per member: no access, view, or view and write. `levels` is by user id; a missing one is no access. */
export function AccessGrants({ members, levels, onChange }: { members: Member[]; levels: Record<string, GrantLevel>; onChange: (levels: Record<string, GrantLevel>) => void }) {
  const { t } = useTranslation();
  if (members.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t("accounts.grants")}</span>
      {members.map((m) => (
        <SelectField
          key={m.userId}
          label={m.displayName || m.email}
          value={levels[m.userId] || "none"}
          onValueChange={(v) => onChange({ ...levels, [m.userId]: v === "none" ? "" : (v as "view" | "write") })}
          options={[
            { value: "none", label: t("accounts.noAccess") },
            { value: "view", label: t("accounts.canView") },
            { value: "write", label: t("accounts.canWrite") },
          ]}
        />
      ))}
    </div>
  );
}

/** The levels as the list the API takes. */
export const grantList = (levels: Record<string, GrantLevel>) =>
  Object.entries(levels)
    .filter(([, l]) => l)
    .map(([userId, level]) => ({ userId, level: level as "view" | "write" }));
