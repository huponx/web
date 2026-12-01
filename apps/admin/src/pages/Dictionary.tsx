import { Can, useAuth } from "@huponx/auth-client";
import {
  AutoSaveSwitchRow,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  iconTone,
  SwitchRow,
  useAction,
  useLoad,
} from "@huponx/ui-kit";
import { Eraser } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useIdentity } from "../api";
import type { CleanupRun, DictionaryGroup, DictionarySettings } from "../api";
import { formatBytes } from "../lib/bytes";
import {
  ActionLabel,
  Actions,
  DoneAlert,
  ErrorAlert,
  Loading,
  PageTitle,
  SelectField,
  TextField,
} from "../components/common";
import { useConfirm } from "../components/ConfirmDialog";
import { ROUTES } from "../authz";

const MAX_SAVED_LIMIT = 1_000_000;
const MAX_RETENTION_HOURS = 8760;
const MAX_CATEGORIES_LIMIT = 200;
const MAX_CATEGORY_NAME_LIMIT = 100;
const MAX_EXPORT_SYNC_WORDS = 5000;

const KIB = 1024;
const MIB = 1024 * KIB;
const GIB = 1024 * MIB;
/** The sizes an administrator can choose; the ones above the ceiling of the deployment are left out. */
const EXPORT_SIZES = [1, 3, 6, 10].map((m) => m * MIB);
const EXPORT_PART_SIZES = [3, 6, 10, 25, 50].map((m) => m * MIB);
const CONTENT_SIZES = [16, 32, 64, 128, 256, 512].map((k) => k * KIB);
const CONTENT_QUOTAS = [
  64 * KIB,
  1 * MIB,
  16 * MIB,
  64 * MIB,
  256 * MIB,
  512 * MIB,
  GIB,
];
const FILE_QUOTAS = [1, 5, 10, 20, 50, 100, 250, 500, 1024].map((m) => m * MIB);

/** The choices up to the ceiling; the current value stays in the list even when it is not one of the usual sizes. */
function sizeOptions(sizes: number[], ceiling: number, current: number) {
  const set = new Set(sizes.filter((b) => b <= ceiling));
  if (current > 0) set.add(current);
  return [...set]
    .sort((a, b) => a - b)
    .map((b) => ({ value: String(b), label: formatBytes(b) }));
}

function Editor({
  initial,
  registry,
}: {
  initial: DictionarySettings;
  registry: DictionaryGroup[];
}) {
  const { t } = useTranslation();
  const api = useIdentity();
  const { can } = useAuth();
  const canWrite = can(ROUTES.putDictSettings);
  const [max, setMax] = useState(String(initial.maxSavedWords));
  const [keep, setKeep] = useState(String(initial.exportedRetentionHours));
  const [maxCats, setMaxCats] = useState(String(initial.maxCategories));
  const [maxName, setMaxName] = useState(String(initial.maxCategoryNameLength));
  const [syncWords, setSyncWords] = useState(
    String(initial.exportSyncMaxWords),
  );
  const [s, setS] = useState(initial);
  // what the service holds: a switch stores this plus its own change, never the other fields of the form as typed
  const [stored, setStored] = useState(initial);
  const a = useAction();
  const syncSizes = sizeOptions(
    EXPORT_SIZES,
    s.exportMaxBytesCeiling,
    s.exportMaxBytes,
  );
  const partSizes = sizeOptions(
    EXPORT_PART_SIZES,
    s.exportPartMaxBytesCeiling,
    s.exportPartMaxBytes,
  );
  const contentSizes = sizeOptions(
    CONTENT_SIZES,
    s.maxContentBytesCeiling,
    s.maxContentBytes,
  );
  const contentQuotas = sizeOptions(
    CONTENT_QUOTAS,
    s.contentUserQuotaCeiling,
    s.contentUserQuota,
  );
  const imageQuotas = sizeOptions(
    FILE_QUOTAS,
    s.imageUserQuotaCeiling,
    s.imageUserQuota,
  );
  const audioQuotas = sizeOptions(
    FILE_QUOTAS,
    s.audioUserQuotaCeiling,
    s.audioUserQuota,
  );
  const set = (patch: Partial<DictionarySettings>) =>
    setS((cur) => ({ ...cur, ...patch }));
  // the system switch of the service decides; the registry only lists the dictionaries (its `enabled` is the caller's)
  const ids = registry.flatMap((g) => g.dictionaries.map((d) => d.id));
  const on = (id: string) => s.dictionaries[id] !== false;
  const oneOn = ids.some(on);

  /** Stores one switch at once and lets the form follow what the service kept; the rest of the form stays as edited. */
  async function saveSwitch(change: Partial<DictionarySettings>) {
    const saved = await api.updateDictionarySettings({ ...stored, ...change });
    setStored(saved);
    set({ allowExportDeck: saved.allowExportDeck, allowExportLink: saved.allowExportLink, removeAfterExport: saved.removeAfterExport, dictionaries: saved.dictionaries });
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const saved = await a.run(
      () =>
        api.updateDictionarySettings({
          ...s,
          dictionaries: Object.fromEntries(ids.map((id) => [id, on(id)])),
          maxSavedWords: Number(max),
          exportedRetentionHours: Number(keep),
          maxCategories: Number(maxCats),
          maxCategoryNameLength: Number(maxName),
          exportSyncMaxWords: Number(syncWords),
        }),
      t("dictionary.saved"),
    );
    if (saved) {
      setS(saved);
      setStored(saved);
      setMax(String(saved.maxSavedWords));
      setKeep(String(saved.exportedRetentionHours));
      setMaxCats(String(saved.maxCategories));
      setMaxName(String(saved.maxCategoryNameLength));
      setSyncWords(String(saved.exportSyncMaxWords));
    }
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={(ev) => void submit(ev)}>
      <Card>
        <CardHeader>
          <CardTitle>{t("dictionary.limits")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <TextField
            label={t("dictionary.maxSaved")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SAVED_LIMIT}
            step={1}
            value={max}
            onChange={(e) => setMax(e.target.value)}
            hint={t("dictionary.maxSavedHint")}
            required
            disabled={!canWrite}
            className="max-w-40"
          />
          <TextField
            label={t("dictionary.maxCategories")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_CATEGORIES_LIMIT}
            step={1}
            value={maxCats}
            onChange={(e) => setMaxCats(e.target.value)}
            hint={t("dictionary.maxCategoriesHint")}
            required
            disabled={!canWrite}
            className="max-w-40"
          />
          <TextField
            label={t("dictionary.maxCategoryName")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_CATEGORY_NAME_LIMIT}
            step={1}
            value={maxName}
            onChange={(e) => setMaxName(e.target.value)}
            hint={t("dictionary.maxCategoryNameHint")}
            required
            disabled={!canWrite}
            className="max-w-40"
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dictionary.storage")}</CardTitle>
          <CardDescription>{t("dictionary.storageHint")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <SelectField
            label={t("dictionary.maxContentBytes")}
            hint={t("dictionary.maxContentBytesHint")}
            value={String(s.maxContentBytes)}
            onValueChange={(v) => set({ maxContentBytes: Number(v) })}
            options={contentSizes}
            disabled={!canWrite}
          />
          <SelectField
            label={t("dictionary.contentUserQuota")}
            hint={t("dictionary.contentUserQuotaHint")}
            value={String(s.contentUserQuota)}
            onValueChange={(v) => set({ contentUserQuota: Number(v) })}
            options={contentQuotas}
            disabled={!canWrite}
          />
          <SelectField
            label={t("dictionary.imageUserQuota")}
            hint={t("dictionary.imageUserQuotaHint")}
            value={String(s.imageUserQuota)}
            onValueChange={(v) => set({ imageUserQuota: Number(v) })}
            options={imageQuotas}
            disabled={!canWrite}
          />
          <SelectField
            label={t("dictionary.audioUserQuota")}
            hint={t("dictionary.audioUserQuotaHint")}
            value={String(s.audioUserQuota)}
            onValueChange={(v) => set({ audioUserQuota: Number(v) })}
            options={audioQuotas}
            disabled={!canWrite}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dictionary.export")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <AutoSaveSwitchRow
            label={t("dictionary.exportDeck")}
            hint={t("dictionary.exportDeckHint")}
            checked={s.allowExportDeck}
            onSave={(v) => saveSwitch({ allowExportDeck: v })}
            disabled={!canWrite}
          />
          <AutoSaveSwitchRow
            label={t("dictionary.exportLink")}
            hint={t("dictionary.exportLinkHint")}
            checked={s.allowExportLink}
            onSave={(v) => saveSwitch({ allowExportLink: v })}
            disabled={!canWrite}
          />
          <AutoSaveSwitchRow
            label={t("dictionary.removeAfterExport")}
            hint={t("dictionary.removeAfterExportHint")}
            checked={s.removeAfterExport}
            onSave={(v) => saveSwitch({ removeAfterExport: v })}
            disabled={!canWrite}
          />
          <SelectField
            label={t("dictionary.exportMaxBytes")}
            hint={t("dictionary.exportMaxBytesHint")}
            value={String(s.exportMaxBytes)}
            onValueChange={(v) => set({ exportMaxBytes: Number(v) })}
            options={syncSizes}
            disabled={!canWrite}
          />
          <SelectField
            label={t("dictionary.exportPartMaxBytes")}
            hint={t("dictionary.exportPartMaxBytesHint")}
            value={String(s.exportPartMaxBytes)}
            onValueChange={(v) => set({ exportPartMaxBytes: Number(v) })}
            options={partSizes}
            disabled={!canWrite}
          />
          <TextField
            label={t("dictionary.exportSyncMaxWords")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_EXPORT_SYNC_WORDS}
            step={1}
            value={syncWords}
            onChange={(e) => setSyncWords(e.target.value)}
            hint={t("dictionary.exportSyncMaxWordsHint")}
            required
            disabled={!canWrite}
            className="max-w-40"
          />
          <TextField
            label={t("dictionary.retention")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_RETENTION_HOURS}
            step={1}
            value={keep}
            onChange={(e) => setKeep(e.target.value)}
            hint={t("dictionary.retentionHint")}
            required
            disabled={!canWrite}
            className="max-w-40"
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dictionary.dictionaries")}</CardTitle>
          <CardDescription>{t("dictionary.oneOn")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {registry.map((g) => (
            <div
              key={g.id}
              className="flex flex-col gap-4"
              data-testid={`group-${g.id}`}
            >
              <h3 className="text-sm font-medium text-muted-foreground">
                {t(`lookup.groups.${g.id}`, { defaultValue: g.id })}
              </h3>
              {g.dictionaries.map((d) => (
                <AutoSaveSwitchRow
                  key={d.id}
                  label={t(`lookup.dictionaries.${d.id}`, {
                    defaultValue: d.id,
                  })}
                  hint={`${d.source} → ${d.target}`}
                  checked={on(d.id)}
                  onSave={(v) =>
                    saveSwitch({ dictionaries: Object.fromEntries(ids.map((id) => [id, id === d.id ? v : stored.dictionaries[id] !== false])) })
                  }
                  // at least one dictionary stays on
                  disabled={!canWrite || (on(d.id) && ids.filter(on).length === 1)}
                />
              ))}
            </div>
          ))}
        </CardContent>
      </Card>
      <ErrorAlert error={a.error} />
      <DoneAlert watch={a.doneId}>{a.done}</DoneAlert>
      <Can route={ROUTES.putDictSettings}>
        <Actions>
          <Button type="submit" busy={a.busy} disabled={!oneOn}>
            {t("dictionary.save")}
          </Button>
        </Actions>
      </Can>
    </form>
  );
}

/** How often the state of a cleanup is read while one is waiting or running. */
const CLEANUP_POLL_MS = 2000;

/**
 * The cleanup of the worker (words that left the list, unused images and audio, files without a row): asks for it
 * now, and follows the request until the worker is done.
 */
function Cleanup() {
  const { t } = useTranslation();
  const api = useIdentity();
  const a = useAction();
  const { confirm, dialog } = useConfirm();
  const [run, setRun] = useState<CleanupRun>();
  const [error, setError] = useState<unknown>();
  // ignore the retention (the words that left the list go now, however recently): off until chosen, on for one request
  const [force, setForce] = useState(false);
  const active = run?.status === "pending" || run?.status === "running";

  useEffect(() => {
    let live = true;
    const read = () =>
      api.getDictionaryCleanup().then(
        (r) => live && (setRun(r), setError(undefined)),
        (e) => live && setError(e),
      );
    void read();
    if (!active) return () => void (live = false);
    const timer = setInterval(() => void read(), CLEANUP_POLL_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [api, active]);

  async function ask() {
    if (
      force &&
      !(await confirm({
        title: t("dictionary.cleanupForceRun"),
        message: t("dictionary.cleanupForceConfirm"),
        confirmLabel: t("dictionary.cleanupForceRun"),
      }))
    )
      return;
    const r = await a.run(() => api.runDictionaryCleanup(force));
    if (r) {
      setRun(r);
      setForce(false);
    }
  }
  return (
    <Can route={ROUTES.getDictCleanup}>
      <Card>
        <CardHeader>
          <CardTitle>{t("dictionary.cleanup")}</CardTitle>
          <CardDescription>{t("dictionary.cleanupHint")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ErrorAlert error={a.error ?? error} />
          {run?.status && (
            <p
              className="text-sm text-muted-foreground"
              data-testid="cleanup-state"
            >
              {run.status === "failed"
                ? t("dictionary.cleanupFailed", { error: run.error })
                : run.status === "done"
                  ? t(run.force ? "dictionary.cleanupForceDone" : "dictionary.cleanupDone", { ...run })
                  : t(`dictionary.cleanup_${run.status}`)}
            </p>
          )}
          <Can route={ROUTES.runDictCleanup}>
            <SwitchRow
              label={t("dictionary.cleanupForce")}
              hint={t("dictionary.cleanupForceHint")}
              checked={force}
              onChange={setForce}
              disabled={active || a.busy}
            />
            <Actions>
              <Button
                type="button"
                variant={force ? "destructive" : "outline"}
                busy={a.busy}
                disabled={active}
                onClick={() => void ask()}
              >
                <ActionLabel icon={Eraser} iconClassName={force ? undefined : iconTone.refresh}>
                  {t(force ? "dictionary.cleanupForceRun" : "dictionary.cleanupRun")}
                </ActionLabel>
              </Button>
            </Actions>
          </Can>
        </CardContent>
      </Card>
      {dialog}
    </Can>
  );
}

/**
 * Settings of the dictionary for the whole system: limits, exports and which dictionaries are on. The switches come
 * from the registry of the service, by group, named by `lookup.dictionaries.<id>` and `lookup.groups.<id>` (the id
 * when a name is missing).
 */
export function Dictionary() {
  const { t } = useTranslation();
  const api = useIdentity();
  const load = useLoad(
    () => Promise.all([api.getDictionarySettings(), api.listDictionaries()]),
    [api],
  );
  return (
    <div className="flex flex-col gap-6">
      <PageTitle description={t("dictionary.intro")}>
        {t("dictionary.title")}
      </PageTitle>
      {load.error ? (
        <ErrorAlert error={load.error} />
      ) : load.data ? (
        <Editor initial={load.data[0]} registry={load.data[1]} />
      ) : (
        <Loading />
      )}
      <Cleanup />
    </div>
  );
}
