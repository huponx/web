import type { AdminProvider, Provider, TestResult } from "@huponx/integration-client";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, InlineMessage, SelectField, Stepper, Switch, TextField, useAction, useLoad } from "@huponx/ui-kit";
import { ArrowLeft, ArrowRight, Pencil, Play, Plus, Power, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActionLabel, Actions, DataTable, DoneAlert, ErrorAlert, Loading, PageTitle, ROW_ACTION } from "../components/common";
import { SpecEditor } from "../components/SpecEditor";
import { parseSpec, pretty, useIntegration } from "../integration";
import { NEW_SPEC } from "../specTemplates";

const ALL = "__all";

/** The providers of the integration service: switch them on and off, edit their spec, try it with real credentials before it goes live. */
export function Integrations() {
  const { t } = useTranslation();
  const api = useIntegration();
  const list = useLoad(() => api.adminProviders(), [api]);
  const toggle = useAction();
  // undefined: no editor; "": a new provider; else the id of the provider
  const [editing, setEditing] = useState<string>();

  async function setEnabled(p: Provider, enabled: boolean) {
    // the stored spec goes back unchanged: only the switch changes
    await toggle.run(async () => {
      const d = await api.adminProvider(p.id);
      await api.adminPutProvider(p.id, {
        name: d.provider.name,
        enabled,
        specJson: d.specJson,
      });
    });
    list.reload(); // the switch shows what is stored, also after a refusal (a spec that was not tested cannot be enabled)
  }

  return (
    <>
      <PageTitle
        description={t("integrations.intro")}
        actions={
          <Button onClick={() => setEditing("")}>
            <Plus aria-hidden="true" />
            {t("integrations.add")}
          </Button>
        }
      >
        {t("integrations.title")}
      </PageTitle>
      <Card className="mt-4">
        <CardContent className="flex flex-col gap-4">
          <ErrorAlert error={list.error ?? toggle.error} />
          {list.loading ? <Loading /> : null}
          {list.data ? (
            <DataTable<Provider>
              rows={list.data}
              rowKey={(p) => p.id}
              columns={[
                {
                  header: t("integrations.provider"),
                  cell: (p) => (
                    <span className="flex flex-col">
                      <strong>{p.name || p.id}</strong>
                      <span className="text-xs text-muted-foreground">{p.id}</span>
                    </span>
                  ),
                },
                {
                  header: t("integrations.specVersion"),
                  cell: (p) => `v${p.specVersion}`,
                },
                {
                  header: t("integrations.kinds"),
                  cell: (p) => (
                    <span className="flex flex-wrap gap-1">
                      {p.kinds.map((k) => (
                        <Badge key={k} variant="secondary">
                          {k}
                        </Badge>
                      ))}
                    </span>
                  ),
                },
                {
                  header: t("integrations.tested"),
                  cell: (p) => <Badge variant={p.tested ? "success" : "warning"}>{p.tested ? t("integrations.testedYes") : t("integrations.testedNo")}</Badge>,
                },
                {
                  header: t("integrations.enabled"),
                  cell: (p) => (
                    <Switch
                      checked={p.enabled}
                      onCheckedChange={(v) => void setEnabled(p, v)}
                      disabled={toggle.busy}
                      aria-label={t("integrations.enableAria", {
                        name: p.name || p.id,
                      })}
                    />
                  ),
                },
                {
                  header: <span className="sr-only">{t("common.actions")}</span>,
                  className: "text-right",
                  cell: (p) => (
                    <Actions>
                      <Button
                        variant="outline"
                        size="sm"
                        className={ROW_ACTION}
                        onClick={() => setEditing(p.id)}
                        aria-label={t("integrations.editAria", {
                          name: p.name || p.id,
                        })}
                      >
                        <ActionLabel icon={Pencil}>{t("integrations.edit")}</ActionLabel>
                      </Button>
                    </Actions>
                  ),
                },
              ]}
            />
          ) : null}
        </CardContent>
      </Card>
      {editing !== undefined ? <Editor key={editing || "new"} providerId={editing} onClose={() => setEditing(undefined)} onSaved={list.reload} /> : null}
    </>
  );
}

const STEPS = ["spec", "test", "activate"] as const;
type Step = (typeof STEPS)[number];

/** The value with the keys of every object in alphabetical order (the order of an array is kept). */
function sortedKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortedKeys);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
        .map(([k, x]) => [k, sortedKeys(x)]),
    );
  return v;
}

/** The same JSON, whatever its layout and the order of its keys: the database keeps a spec as jsonb, which gives the keys back in another order than they were typed. */
export function sameSpec(a: string, b: string): boolean {
  try {
    return JSON.stringify(sortedKeys(JSON.parse(a))) === JSON.stringify(sortedKeys(JSON.parse(b)));
  } catch {
    return a === b;
  }
}

/** Add or edit a provider in three steps: write and save the spec, test the saved version, switch it on. */
function Editor({ providerId, onClose, onSaved }: { providerId: string; onClose: () => void; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const api = useIntegration();
  const isNew = providerId === "";
  // the id of the saved provider: a new one has none until the first save
  const [savedId, setSavedId] = useState(providerId);
  const detail = useLoad<AdminProvider | undefined>(() => (savedId === "" ? Promise.resolve(undefined) : api.adminProvider(savedId)), [api, savedId]);
  const save = useAction();
  const toggle = useAction();
  const [step, setStep] = useState<Step>("spec");
  const [id, setId] = useState(providerId);
  const [name, setName] = useState("");
  const [spec, setSpec] = useState(isNew ? NEW_SPEC : "");
  const [loaded, setLoaded] = useState(isNew);

  // the stored spec fills the editor once; a later reload (after a save) keeps what is typed
  useEffect(() => {
    if (loaded || !detail.data) return;
    setSpec(detail.data.specJson);
    setName(detail.data.provider.name);
    setLoaded(true);
  }, [detail.data, loaded]);

  const parsed = useMemo(() => parseSpec(spec), [spec]);
  const stored = detail.data;
  const dirty = !stored || !sameSpec(spec, stored.specJson);
  const when = (v?: string) => (v ? new Date(v).toLocaleString(i18n.resolvedLanguage) : "");

  async function submit() {
    if (parsed.error) return;
    const pid = savedId || id.trim();
    const p = await save.run(
      () =>
        api.adminPutProvider(pid, {
          name: name.trim() || pid,
          enabled: !!stored?.provider.enabled && !dirty,
          specJson: spec,
        }),
      t("integrations.saved"),
    );
    if (!p) return;
    onSaved();
    if (savedId === "") setSavedId(pid);
    else detail.reload();
  }

  async function setEnabled(enabled: boolean) {
    if (!stored) return;
    // the stored spec goes back unchanged: only the switch changes
    const p = await toggle.run(() =>
      api.adminPutProvider(stored.provider.id, {
        name: stored.provider.name,
        enabled,
        specJson: stored.specJson,
      }),
    );
    if (p) onSaved();
    detail.reload(); // shows what is stored, also after a refusal
  }

  function tested() {
    onSaved();
    detail.reload();
  }

  if (!isNew && !loaded) return detail.error ? <ErrorAlert error={detail.error} /> : <Loading />;
  return (
    <>
      <Card className="mt-4" data-testid="integration-editor">
        <CardHeader>
          <CardTitle>
            {isNew && !stored
              ? t("integrations.new")
              : t("integrations.editing", {
                  name: stored?.provider.name || providerId,
                })}
          </CardTitle>
          {stored ? (
            <CardDescription className="flex flex-wrap items-center gap-2">
              <span data-testid="spec-version">
                {t("integrations.specVersionIs", {
                  version: stored.provider.specVersion,
                })}
              </span>
              <Badge variant={stored.provider.tested ? "success" : "warning"}>{stored.provider.tested ? t("integrations.testedYes") : t("integrations.testedNo")}</Badge>
            </CardDescription>
          ) : (
            <CardDescription>{t("integrations.newHint")}</CardDescription>
          )}
          <div className="pt-2">
            <Stepper current={STEPS.indexOf(step) + 1} label={t("integrations.wizard.steps")} steps={STEPS.map((k) => t(`integrations.wizard.${k}`))} />
          </div>
        </CardHeader>
        {step === "spec" ? (
          <CardContent className="flex flex-col gap-4">
            {savedId === "" ? <TextField label={t("integrations.id")} value={id} onChange={(e) => setId(e.target.value)} maxLength={64} clearable={false} /> : null}
            <TextField label={t("integrations.name")} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} clearable={false} />
            <SpecEditor value={spec} onChange={setSpec} jsonError={parsed.error} />
            {stored?.provider.enabled && dirty ? (
              <InlineMessage tone="muted" size="sm">
                {t("integrations.wizard.offOnSave")}
              </InlineMessage>
            ) : null}
            <ErrorAlert error={save.error} />
            <DoneAlert watch={save.doneId}>{save.done}</DoneAlert>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>
                {t("common.close")}
              </Button>
              <Button variant="outline" busy={save.busy} disabled={!!parsed.error || id.trim() === "" || (!!stored && !dirty && name.trim() === stored.provider.name)} onClick={() => void submit()}>
                <Save aria-hidden="true" />
                {t("common.save")}
              </Button>
              <Button disabled={!stored || dirty} onClick={() => setStep("test")}>
                {t("integrations.wizard.next", {
                  step: t("integrations.wizard.test"),
                })}
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
            {stored && stored.history.length > 0 ? (
              <section className="flex flex-col gap-2" data-testid="spec-history">
                <h2 className="text-sm font-medium">{t("integrations.history")}</h2>
                <ul className="flex flex-col divide-y rounded border">
                  {stored.history.map((h) => (
                    <li key={h.specVersion} className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm">
                      <span>
                        <strong>v{h.specVersion}</strong> <span className="text-muted-foreground">{[h.changedBy, when(h.changedAt)].filter(Boolean).join(" · ")}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSpec(h.specJson)}
                        aria-label={t("integrations.loadAria", {
                          version: h.specVersion,
                        })}
                      >
                        {t("integrations.load")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </CardContent>
        ) : null}
      </Card>
      {step === "test" && stored ? (
        <>
          {dirty ? (
            <InlineMessage tone="muted" size="sm" className="mt-4">
              {t("integrations.wizard.dirty")}
            </InlineMessage>
          ) : null}
          <TestPanel providerId={stored.provider.id} spec={spec} parsedError={parsed.error} fields={parsed.fields} datasets={parsed.datasets} onDone={tested} />
          <StepNav
            back={() => setStep("spec")}
            next={() => setStep("activate")}
            nextLabel={t("integrations.wizard.next", {
              step: t("integrations.wizard.activate"),
            })}
          />
        </>
      ) : null}
      {step === "activate" && stored ? (
        <Card className="mt-4" data-testid="integration-activate">
          <CardHeader>
            <CardTitle>{t("integrations.wizard.activate")}</CardTitle>
            <CardDescription>{t("integrations.wizard.activateHint")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">{t("integrations.name")}</dt>
              <dd>{stored.provider.name || stored.provider.id}</dd>
              <dt className="text-muted-foreground">{t("integrations.specVersion")}</dt>
              <dd>v{stored.provider.specVersion}</dd>
              <dt className="text-muted-foreground">{t("integrations.tested")}</dt>
              <dd>
                <Badge variant={stored.provider.tested ? "success" : "warning"}>{stored.provider.tested ? t("integrations.testedYes") : t("integrations.testedNo")}</Badge>
              </dd>
              <dt className="text-muted-foreground">{t("integrations.enabled")}</dt>
              <dd>
                <Badge variant={stored.provider.enabled ? "success" : "secondary"}>{stored.provider.enabled ? t("integrations.wizard.on") : t("integrations.wizard.off")}</Badge>
              </dd>
            </dl>
            {dirty ? (
              <InlineMessage tone="muted" size="sm">
                {t("integrations.wizard.dirty")}
              </InlineMessage>
            ) : null}
            {!stored.provider.tested && !stored.provider.enabled ? (
              <InlineMessage tone="muted" size="sm">
                {t("integrations.wizard.needTest")}
              </InlineMessage>
            ) : null}
            <ErrorAlert error={toggle.error} />
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep("test")}>
                <ArrowLeft aria-hidden="true" />
                {t("integrations.wizard.back")}
              </Button>
              <Button busy={toggle.busy} variant={stored.provider.enabled ? "outline" : "default"} disabled={!stored.provider.enabled && !stored.provider.tested} onClick={() => void setEnabled(!stored.provider.enabled)}>
                <Power aria-hidden="true" />
                {stored.provider.enabled ? t("integrations.wizard.disable") : t("integrations.wizard.enable")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}

function StepNav({ back, next, nextLabel }: { back: () => void; next: () => void; nextLabel: string }) {
  const { t } = useTranslation();
  return (
    <div className="mt-4 flex justify-between gap-2">
      <Button variant="ghost" onClick={back}>
        <ArrowLeft aria-hidden="true" />
        {t("integrations.wizard.back")}
      </Button>
      <Button onClick={next}>
        {nextLabel}
        <ArrowRight aria-hidden="true" />
      </Button>
    </div>
  );
}

function TestPanel({ providerId, spec, parsedError, fields, datasets, onDone }: { providerId: string; spec: string; parsedError: string; fields: ReturnType<typeof parseSpec>["fields"]; datasets: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  const api = useIntegration();
  const run = useAction();
  // the credentials live here only: sent in the test request, never stored, gone when the panel closes
  const [values, setValues] = useState<Record<string, string>>({});
  const [dataset, setDataset] = useState(ALL);
  const [result, setResult] = useState<TestResult>();

  async function go() {
    const sent = Object.fromEntries(fields.flatMap((f) => (values[f.key] ? [[f.key, values[f.key]!]] : [])));
    const r = await run.run(() =>
      api.adminTestProvider(providerId, {
        specJson: spec,
        values: sent,
        dataset: dataset === ALL ? "" : dataset,
      }),
    );
    if (r) {
      setResult(r);
      onDone(); // a passing test marks the saved version as tested
    }
  }

  return (
    <Card className="mt-4" data-testid="integration-test">
      <CardHeader>
        <CardTitle>{t("integrations.test.title")}</CardTitle>
        <CardDescription>{t("integrations.test.hint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form
          className="flex flex-col gap-4"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            void go();
          }}
        >
          {fields.map((f) => (
            <TextField
              key={f.key}
              label={f.label}
              name={f.key}
              type={f.secret ? "password" : "text"}
              autoComplete={f.secret ? "new-password" : "off"}
              spellCheck={false}
              clearable={false}
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((cur) => ({ ...cur, [f.key]: e.target.value }))}
            />
          ))}
          <SelectField label={t("integrations.test.dataset")} value={dataset} onValueChange={setDataset} options={[{ value: ALL, label: t("integrations.test.allDatasets") }, ...datasets.map((d) => ({ value: d, label: d }))]} />
          <ErrorAlert error={run.error} />
          <div className="flex justify-end">
            <Button type="submit" busy={run.busy} disabled={!!parsedError}>
              <Play aria-hidden="true" />
              {t("integrations.test.run")}
            </Button>
          </div>
        </form>
        {result ? <Result r={result} /> : null}
      </CardContent>
    </Card>
  );
}

function Result({ r }: { r: TestResult }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4" data-testid="test-result">
      <InlineMessage tone={r.ok ? "success" : "error"} size="sm">
        {r.ok && r.errorReason === "challenge_reached"
          ? t("integrations.test.challengeReached")
          : r.ok
            ? t("integrations.test.ok", { count: r.recordCount })
            : t("integrations.test.failed", {
                reason: r.errorReason,
                message: r.errorMessage,
              })}
      </InlineMessage>
      {r.trace.length > 0 ? (
        <DataTable
          rows={r.trace.map((s, i) => ({ ...s, i }))}
          rowKey={(s) => String(s.i)}
          columns={[
            { header: t("integrations.test.step"), cell: (s) => s.step },
            { header: t("integrations.test.method"), cell: (s) => s.method },
            { header: t("integrations.test.host"), cell: (s) => s.host },
            { header: t("integrations.test.status"), cell: (s) => s.status },
            { header: t("integrations.test.ms"), cell: (s) => s.durationMs },
            { header: t("integrations.test.note"), cell: (s) => s.note },
          ]}
        />
      ) : null}
      {r.samples.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium">{t("integrations.test.samples")}</h2>
          {r.samples.map((s) => (
            <div key={s.id || s.externalKey} className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{[s.dataset, s.kind, s.externalKey].filter(Boolean).join(" · ")}</span>
              <pre className="overflow-x-auto rounded bg-muted p-2 text-xs" data-testid="sample">
                {pretty(s.payloadJson)}
              </pre>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
