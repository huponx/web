import { useAuth } from "@huponx/auth-client";
import { ConnectionsPage, integrationApi, integrationLabels } from "@huponx/integration-client";
import type { Consumer, ConsumerSettingsSlot } from "@huponx/integration-client";
import { SelectField } from "@huponx/ui-kit";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AccountField } from "../components/AccountField";
import { CategoryField } from "../components/CategoryField";
import { MemberSelect } from "../components/MemberSelect";
import type { Direction } from "../billApi";
import { useBill } from "../context";

/** What a connection tells the bill app about the bills it imports. */
interface BillSettings {
  direction: Direction;
  visibility: "shared" | "personal";
  assigneeId: string;
  financeCategoryId: string;
  financeAccountId: string;
}

/** The accounts linked at providers; the invoices they bring become bills with the settings chosen here (the key of the consumer is `bill`). */
export function IntegrationsPage() {
  const { t, i18n } = useTranslation();
  const { client } = useAuth();
  const { workspace, userId, family } = useBill();
  const api = useMemo(() => integrationApi(client), [client]);
  const labels = integrationLabels(t);
  const consumers: Consumer[] = [{ id: "bill", label: t("integrations.consumerBill") }];
  const defaults: BillSettings = { direction: "payable", visibility: "shared", assigneeId: userId, financeCategoryId: "", financeAccountId: "" };

  const slot: ConsumerSettingsSlot = (_consumer, value, onChange) => {
    const s = { ...defaults, ...value } as BillSettings;
    const set = (change: Partial<BillSettings>) => onChange({ ...s, ...change });
    return (
      <>
        <SelectField
          label={t("integrations.direction")}
          value={s.direction}
          // the kinds of category differ by direction: a category of the other kind would be refused
          onValueChange={(v) => set({ direction: v as Direction, financeCategoryId: "" })}
          options={[
            { value: "payable", label: t("direction.payable") },
            { value: "receivable", label: t("direction.receivable") },
          ]}
        />
        {family ? (
          <>
            <SelectField
              label={t("integrations.visibility")}
              value={s.visibility}
              onValueChange={(v) => set({ visibility: v as BillSettings["visibility"] })}
              options={[
                { value: "shared", label: t("visibility.shared") },
                { value: "personal", label: t("visibility.personal") },
              ]}
            />
            <MemberSelect label={t("integrations.assignee")} value={s.assigneeId} onChange={(v) => set({ assigneeId: v })} />
          </>
        ) : null}
        <CategoryField direction={s.direction} value={s.financeCategoryId} onChange={(id) => set({ financeCategoryId: id })} />
        <AccountField label={t("integrations.account")} hint={t("integrations.accountHint")} value={s.financeAccountId} onChange={(id) => set({ financeAccountId: id })} />
      </>
    );
  };

  return <ConnectionsPage api={api} workspaceId={workspace.id} labels={labels} consumers={consumers} consumerDefaults={{ bill: { ...defaults } }} consumerSettings={slot} locale={i18n.resolvedLanguage} live />;
}
