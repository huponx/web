import { ErrorAlert, Loading, SelectField } from "@huponx/ui-kit";
import { Plug } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useEvn } from "../context";
import { ALL_METERS } from "../lib/usage";

/** What a page shows when the workspace has no account that brings usage yet. */
export function NoAccount() {
  const { t } = useTranslation();
  const { workspace } = useEvn();
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-card p-6 text-center" data-testid="no-account">
      <Plug className="size-8 text-primary" aria-hidden="true" />
      <h2 className="text-lg font-semibold">{t("evn.noAccount.title")}</h2>
      <p className="text-sm text-muted-foreground">{t("evn.noAccount.body")}</p>
      <Link to={`/w/${workspace.id}/accounts`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        {t("evn.noAccount.link")}
      </Link>
    </div>
  );
}

/** The account (when there are several) and the meter (when there are several) the page is about. */
function Pickers({ meters }: { meters: boolean }) {
  const { t } = useTranslation();
  const e = useEvn();
  const showAccount = e.connections.length > 1;
  const showMeter = meters && e.meters.length > 1;
  if (!showAccount && !showMeter) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="pickers">
      {showAccount ? <SelectField label={t("evn.account")} value={e.connection?.id ?? ""} onValueChange={e.chooseConnection} options={e.connections.map((c) => ({ value: c.id, label: c.label || c.providerName }))} /> : null}
      {showMeter ? (
        <SelectField
          label={t("evn.meter")}
          value={e.meter}
          onValueChange={e.chooseMeter}
          options={[{ value: ALL_METERS, label: t("evn.allMeters") }, ...e.meters.map((m) => ({ value: m, label: m ? t("evn.meterName", { id: m }) : t("evn.meterUnnamed") }))]}
        />
      ) : null}
    </div>
  );
}

/**
 * The states every page shares: no account yet (a link to Accounts), reading, an error, and then the pickers and the page.
 * `usage: false` is for a page that does not need the readings (the settings): it waits for the accounts only.
 */
export function Gate({ usage = true, children }: { usage?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const e = useEvn();
  if (!e.connection) return <NoAccount />;
  return (
    <>
      <Pickers meters={usage} />
      {usage ? (
        e.error ? (
          <ErrorAlert error={e.error} />
        ) : e.loading || !e.days ? (
          <Loading />
        ) : e.days.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-testid="no-data">
            {t("evn.noData")}
          </p>
        ) : (
          children
        )
      ) : (
        children
      )}
    </>
  );
}
