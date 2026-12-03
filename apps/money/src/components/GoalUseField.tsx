import { MoneyField, SelectField, useLoad } from "@huponx/ui-kit";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useFinanceContext } from "../context";
import type { SavingsGoal, SavingsUse, SavingsUseInput } from "../finance";

/** What the person chose: the goal, how much of it is used, and what happens to the goal after. `amount` is null until typed. */
export interface GoalUseDraft {
  goalId: string;
  amount: number | null;
  /** keep: the goal goes on; used_release: the goal is used and gives back the rest; used_keep: it is used and keeps the rest. */
  after: "keep" | "used_release" | "used_keep";
}

export const NO_GOAL: GoalUseDraft = { goalId: "", amount: null, after: "keep" };

/** The request of a draft, or nothing when no goal is chosen or the amount is missing. */
export function goalUseInput(d: GoalUseDraft): SavingsUseInput | undefined {
  if (!d.goalId || !d.amount || d.amount <= 0) return undefined;
  return { goalId: d.goalId, amount: d.amount, markUsed: d.after !== "keep", releaseUnused: d.after === "used_release" };
}

/** What a goal holds on one account (0 when nothing). */
const heldOn = (g: SavingsGoal, accountId: string) => g.allocations.find((a) => !a.masked && a.accountId === accountId)?.amount ?? 0;

/**
 * "Related saving goal": the goal whose money an expense, a transfer or a debt payment uses. Only the goals that can give
 * money to it are offered: in its currency, writable, not used or archived, holding money on `accountId` (the account the
 * money leaves). `cost` is what the expense, transfer or payment costs: the amount used cannot be more.
 */
export function GoalUseField({ accountId, currency, cost, value, onChange, hidden }: { accountId: string; currency: string; cost: number | null; value: GoalUseDraft; onChange: (v: GoalUseDraft) => void; hidden?: boolean }) {
  const { t, i18n } = useTranslation();
  const { api, money, tick } = useFinanceContext();
  const goals = useLoad(() => api.savingsGoals(), [api, tick]);
  const offered = useMemo(() => (goals.data?.goals ?? []).filter((g) => g.canWrite && !g.archived && g.status !== "used" && g.currency === currency && heldOn(g, accountId) > 0), [goals.data, currency, accountId]);
  const chosen = offered.find((g) => g.id === value.goalId);
  const held = chosen ? heldOn(chosen, accountId) : 0;
  const most = Math.min(held, cost ?? held);
  // a goal that stops being offered (another account, another amount) is dropped; the amount follows the cost until it is typed
  useEffect(() => {
    if (value.goalId && !chosen && goals.data) onChange(NO_GOAL);
  }, [value.goalId, chosen, goals.data, onChange]);
  useEffect(() => {
    if (chosen && (value.amount === null || value.amount > most)) onChange({ ...value, amount: most });
  }, [chosen, most, value, onChange]);
  if (hidden || offered.length === 0) return null;
  const rest = chosen ? held - (value.amount ?? 0) : 0;
  const afterOptions = [
    { value: "keep", label: t("savings.afterKeep") },
    { value: "used_release", label: rest > 0 ? t("savings.afterUsedRelease", { amount: money(rest, currency) }) : t("savings.afterUsed") },
    ...(rest > 0 ? [{ value: "used_keep", label: t("savings.afterUsedKeep", { amount: money(rest, currency) }) }] : []),
  ];
  return (
    <div className="flex flex-col gap-3" data-testid="goal-use">
      <SelectField
        label={t("savings.relatedGoal")}
        value={value.goalId || "none"}
        onValueChange={(v) =>
          onChange(
            v === "none"
              ? NO_GOAL
              : {
                  goalId: v,
                  amount: Math.min(
                    heldOn(
                      offered.find((g) => g.id === v)!,
                      accountId,
                    ),
                    cost ?? Infinity,
                  ),
                  after: "keep",
                },
          )
        }
        options={[{ value: "none", label: t("savings.relatedGoalNone") }, ...offered.map((g) => ({ value: g.id, label: g.name, detail: t("savings.heldHere", { amount: money(heldOn(g, accountId), g.currency) }) }))]}
      />
      {chosen ? (
        <>
          <MoneyField
            label={t("savings.useAmount")}
            hint={t("savings.useHint")}
            value={value.amount}
            onValueChange={(v) => onChange({ ...value, amount: v === null ? null : Math.min(v, most) })}
            currency={currency}
            shorthand
            locale={i18n.resolvedLanguage}
          />
          <SelectField label={t("savings.afterUse")} value={value.after} onValueChange={(v) => onChange({ ...value, after: v as GoalUseDraft["after"] })} options={afterOptions} />
        </>
      ) : null}
    </div>
  );
}

/** The goals whose money an expense, a transfer or a debt payment uses, one line each; a goal the caller cannot see has no name. */
export function SavingsUseLines({ uses, currency, className }: { uses: SavingsUse[]; currency: string; className?: string }) {
  const { t } = useTranslation();
  const { money } = useFinanceContext();
  if (uses.length === 0) return null;
  return (
    <div className={className} data-testid="savings-uses">
      {uses.map((u, i) => (
        <div key={u.goalId || i}>{u.goalName ? t("savings.linkedGoal", { name: u.goalName, amount: money(u.amount, currency) }) : t("savings.linkedGoalPrivate", { amount: money(u.amount, currency) })}</div>
      ))}
    </div>
  );
}
