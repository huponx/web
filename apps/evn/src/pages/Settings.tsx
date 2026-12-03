import { Button, Card, CardContent, CardHeader, CardTitle, DoneAlert, ErrorAlert, PageTitle, SelectField, TextField, useAction } from "@huponx/ui-kit";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Gate } from "../components/Gate";
import { useEvn } from "../context";
import { DEFAULT_SETTINGS, MAX_ALERTS, MAX_TIERS, addTier, draftOf, mergeConsumerSettings, readAlerts, readDraft, removeTier, tierBoundaries, withEvnConsumer } from "../lib/settings";
import type { AlertIssue, ForecastMethod, TariffDraft, TariffIssue } from "../lib/settings";
import { Plus, Trash2 } from "lucide-react";

/** The tariff and the forecast method of the account, stored on the connection (`consumerSettings.evn`). */
export function SettingsPage() {
  const { t } = useTranslation();
  const { connection } = useEvn();
  return (
    <>
      <PageTitle description={t("evn.settings.hint")}>{t("nav.settings")}</PageTitle>
      <Gate usage={false}>
        {/* keyed by the account: choosing another one starts the form from its settings (after a save the form already holds them) */}
        {connection ? <Form key={connection.id} /> : null}
      </Gate>
    </>
  );
}

function Form() {
  const { t } = useTranslation();
  const { api, workspace, connection, settings, reloadConnections } = useEvn();
  const act = useAction();
  const [draft, setDraft] = useState<TariffDraft>(() => draftOf(settings.tariff));
  const [forecast, setForecast] = useState<ForecastMethod>(settings.forecast);
  const [issues, setIssues] = useState<TariffIssue[]>([]);
  const [alerts, setAlerts] = useState<string[]>(() => (settings.alerts?.monthKwh ?? []).map(String));
  const [alertIssues, setAlertIssues] = useState<AlertIssue[]>([]);
  if (!connection) return null;
  const last = draft.tiers.length - 1;
  const issueOf = (code: TariffIssue["code"], row?: number) => issues.find((i) => i.code === code && (row === undefined || ("row" in i && i.row === row)));
  const message = (i: TariffIssue | undefined, row?: number) => (i ? t(`evn.settings.issues.${i.code}`, { n: (row ?? 0) + 1 }) : undefined);
  const setRow = (i: number, change: Partial<TariffDraft["tiers"][number]>) => {
    setDraft((d) => ({ ...d, tiers: d.tiers.map((r, j) => (j === i ? { ...r, ...change } : r)) }));
    setIssues([]);
  };

  const alertIssue = (row: number) => alertIssues.find((i) => "row" in i && i.row === row);
  const setAlert = (i: number, value: string) => (setAlerts((a) => a.map((x, j) => (j === i ? value : x))), setAlertIssues([]));
  const useTiers = () => {
    // the boundaries of the tariff as it stands in the form; the saved tariff when the form has a wrong number
    const r = readDraft(draft);
    setAlerts(tierBoundaries(r.tariff ?? settings.tariff).map(String));
    setAlertIssues([]);
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    const r = readDraft(draft);
    const a = readAlerts(alerts);
    if (!r.tariff || !a.monthKwh) {
      setIssues(r.issues ?? []);
      setAlertIssues(a.issues);
      return;
    }
    setIssues([]);
    setAlertIssues([]);
    const evn = { tariff: r.tariff, forecast, ...(a.monthKwh.length > 0 ? { alerts: { monthKwh: a.monthKwh } } : {}) };
    const saved = await act.run(
      () => api.updateConnection(workspace.id, connection!.id, { consumers: withEvnConsumer(connection!.consumers), consumerSettingsJson: mergeConsumerSettings(connection!.consumerSettingsJson, evn) }),
      t("evn.settings.saved"),
    );
    if (saved) reloadConnections();
  }

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.settings.tariff")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("evn.settings.tariffHint")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* a card of two fields per tier: it stacks on a phone, no wide table */}
          {draft.tiers.map((row, i) => (
            <fieldset key={i} className="relative grid gap-3 rounded-lg border p-3 sm:grid-cols-2" data-testid={`tier-${i + 1}`}>
              <legend className="px-1 text-sm font-medium">{t("evn.settings.tier", { n: i + 1 })}</legend>
              {draft.tiers.length > 1 ? (
                <Button type="button" variant="ghost" size="icon" className="absolute -top-3 right-2 size-7 bg-card" aria-label={t("evn.settings.tierRemove", { n: i + 1 })} onClick={() => (setDraft((d) => removeTier(d, i)), setIssues([]))}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
              {i < last ? (
                <TextField
                  label={t("evn.settings.upTo", { n: i + 1 })}
                  type="text"
                  inputMode="decimal"
                  value={row.upTo}
                  onChange={(e) => setRow(i, { upTo: e.target.value })}
                  error={message(issueOf("upToInvalid", i) ?? issueOf("upToNotIncreasing", i), i)}
                />
              ) : (
                <p className="self-end pb-2 text-sm text-muted-foreground">{t("evn.settings.above", { from: draft.tiers[i - 1]?.upTo ?? "" })}</p>
              )}
              <TextField label={t("evn.settings.price", { n: i + 1 })} type="text" inputMode="decimal" value={row.price} onChange={(e) => setRow(i, { price: e.target.value })} error={message(issueOf("priceInvalid", i), i)} />
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={draft.tiers.length >= MAX_TIERS} onClick={() => (setDraft((d) => addTier(d)), setIssues([]))}>
              <Plus className="size-4" aria-hidden="true" />
              {t("evn.settings.tierAdd")}
            </Button>
            {draft.tiers.length >= MAX_TIERS ? <span className="text-xs text-muted-foreground">{t("evn.settings.tierMax", { count: MAX_TIERS })}</span> : null}
          </div>
          <TextField label={t("evn.settings.vat")} type="text" inputMode="decimal" value={draft.vatPercent} onChange={(e) => (setDraft((d) => ({ ...d, vatPercent: e.target.value })), setIssues([]))} error={message(issueOf("vatInvalid"))} />
          <p className="text-xs text-muted-foreground">{t("evn.settings.scope", { account: connection.label || connection.providerName })}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.settings.forecast")}</CardTitle>
        </CardHeader>
        <CardContent>
          <SelectField
            label={t("evn.forecast.method")}
            hint={t("evn.settings.forecastHint")}
            value={forecast}
            onValueChange={(v) => setForecast(v as ForecastMethod)}
            options={[
              { value: "month", label: t("evn.forecast.methodMonth") },
              { value: "week", label: t("evn.forecast.methodWeek") },
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("evn.settings.alerts")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("evn.settings.alertsHint")}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {alerts.length === 0 ? <p className="text-sm text-muted-foreground">{t("evn.settings.alertsNone")}</p> : null}
          {alerts.map((value, i) => (
            <div key={i} className="flex items-start gap-2" data-testid={`alert-${i + 1}`}>
              <div className="min-w-0 flex-1">
                <TextField
                  label={t("evn.settings.alertLabel", { n: i + 1 })}
                  type="text"
                  inputMode="decimal"
                  value={value}
                  onChange={(e) => setAlert(i, e.target.value)}
                  error={alertIssue(i) ? t(`evn.settings.issues.${alertIssue(i)!.code}`, { n: i + 1 }) : undefined}
                />
              </div>
              <Button type="button" variant="outline" size="icon" className="mt-6 shrink-0" aria-label={t("evn.settings.alertRemove", { n: i + 1 })} onClick={() => (setAlerts((a) => a.filter((_, j) => j !== i)), setAlertIssues([]))}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          {alertIssues.some((i) => i.code === "alertTooMany") ? (
            <p role="alert" className="text-sm text-destructive">
              {t("evn.settings.issues.alertTooMany")}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={alerts.length >= MAX_ALERTS} onClick={() => setAlerts((a) => [...a, ""])}>
              <Plus className="size-4" aria-hidden="true" />
              {t("evn.settings.alertAdd")}
            </Button>
            <Button type="button" variant="outline" onClick={useTiers}>
              {t("evn.settings.alertsFromTariff")}
            </Button>
          </div>
        </CardContent>
      </Card>
      <ErrorAlert error={act.error} />
      <DoneAlert watch={act.doneId}>{act.done}</DoneAlert>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDraft(draftOf(DEFAULT_SETTINGS.tariff));
            setForecast(DEFAULT_SETTINGS.forecast);
            setAlerts([]);
            setAlertIssues([]);
            setIssues([]);
          }}
        >
          {t("evn.settings.reset")}
        </Button>
        <Button type="submit" busy={act.busy}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}
