import { useAuth } from "@huponx/auth-client";
import { ConnectionsPage, integrationApi, integrationLabels } from "@huponx/integration-client";
import type { Consumer } from "@huponx/integration-client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useEvn } from "../context";

/** The accounts linked at electricity providers (not every account of the workspace). A connection that feeds this app lists the consumer `evn` (a new one starts with it checked). */
export function IntegrationsPage() {
  const { t, i18n } = useTranslation();
  const { client } = useAuth();
  const { workspace, api: given } = useEvn();
  const own = useMemo(() => integrationApi(client), [client]);
  const labels = integrationLabels(t);
  const consumers: Consumer[] = [{ id: "evn", label: t("integrations.consumerEvn") }];
  return <ConnectionsPage api={given ?? own} workspaceId={workspace.id} labels={labels} consumers={consumers} locale={i18n.resolvedLanguage} live category="electricity" />;
}
