import { Alert, AutoAlert, AutoSaveSwitchRow, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Collapse, ErrorAlert, Input, Label, Loading, PageTitle, Progress, ToggleGroup, ToggleGroupItem } from "@huponx/ui-kit";
import { Lock } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_DECK,
  dictionaryOn,
  MAX_DESIRED_RETENTION,
  MAX_LOOKUP_WORDS,
  MAX_REVIEW_MAX_PER_DAY,
  MAX_REVIEW_NEW_PER_DAY,
  MIN_DESIRED_RETENTION,
  useDictionary,
} from "../api";
import type {
  OptimizeResult,
  ReviewAlgorithm,
  UserSettings,
} from "../api";
import { formatBytes } from "../lib/bytes";
import { dictionaryLabel, groupLabel, useRegistry } from "../lib/registry";
import { useSettings } from "../lib/settings";
import { nearlyFull, useStorage } from "../lib/useStorage";

/** What the user stores of content, images and audio against the limits that apply to them. */
function StorageCard() {
  const { t } = useTranslation();
  const { storage } = useStorage();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.storage")}</CardTitle>
        <CardDescription>{t("settings.storageHint")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {storage ? (
          (["content", "image", "audio"] as const).map((k) => {
            const u = storage[k];
            return (
              <div key={k} className="space-y-1.5" data-testid={`storage-${k}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-sm font-medium">
                    {t(`settings.storage_${k}`)}
                  </span>
                  <span
                    className={
                      nearlyFull(u)
                        ? "text-sm font-medium text-destructive"
                        : "text-sm text-muted-foreground"
                    }
                  >
                    {t("settings.storageUsage", {
                      used: formatBytes(u.used),
                      limit: formatBytes(u.limit),
                    })}
                  </span>
                </div>
                <Progress
                  value={Math.min(u.used, u.limit)}
                  max={Math.max(u.limit, 1)}
                  tone={nearlyFull(u) ? "destructive" : "primary"}
                  className="h-1.5"
                  aria-label={t(`settings.storage_${k}`)}
                />
              </div>
            );
          })
        ) : (
          <Loading />
        )}
      </CardContent>
    </Card>
  );
}

function DictionaryRow({
  label,
  hint,
  checked,
  onSave,
  offByAdmin,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onSave: (v: boolean) => Promise<unknown>;
  offByAdmin: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <AutoSaveSwitchRow
      label={label}
      hint={hint}
      checked={checked && !offByAdmin}
      onSave={onSave}
      disabled={offByAdmin || disabled}
      extra={
        offByAdmin ? (
          <span className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning-ink">
            <Lock className="size-3" aria-hidden="true" />
            {t("settings.offByAdmin")}
          </span>
        ) : null
      }
    />
  );
}

/**
 * FSRS parameters of the user: fit them to the own review history, see when that was last done and go back to the
 * defaults. The service fits on request only and stores the result when it predicts better than the defaults.
 */
function FsrsParameters() {
  const { t } = useTranslation();
  const api = useDictionary();
  const { settings, setFsrs } = useSettings();
  const [busy, setBusy] = useState<"optimize" | "restore">();
  const [result, setResult] = useState<OptimizeResult>();
  const [error, setError] = useState<unknown>();
  const trained = settings.fsrsTrainedAt;

  async function run(restore: boolean) {
    setBusy(restore ? "restore" : "optimize");
    // the notices below stay on screen while it runs and change their content when it is over
    try {
      const r = await api.optimizeReview(restore);
      setError(undefined);
      if (restore) {
        setFsrs("", 0);
        setResult(undefined);
      } else {
        setResult(r);
        if (r.applied) setFsrs(r.trainedAt, r.reviewCount);
      }
    } catch (e) {
      setResult(undefined);
      setError(e);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <div className="space-y-2" data-testid="fsrs-parameters">
      <Label>{t("settings.fsrsParameters")}</Label>
      <p className="text-xs text-muted-foreground">
        {trained
          ? t("settings.fsrsTrained", {
              count: settings.fsrsReviewCount,
              date: new Date(trained).toLocaleDateString(),
            })
          : t("settings.fsrsDefault")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          busy={busy === "optimize"}
          disabled={busy !== undefined}
          onClick={() => void run(false)}
        >
          {t("settings.fsrsOptimize")}
        </Button>
        {trained ? (
          <Button
            type="button"
            variant="outline"
            busy={busy === "restore"}
            disabled={busy !== undefined}
            onClick={() => void run(true)}
          >
            {t("settings.fsrsRestore")}
          </Button>
        ) : null}
      </div>
      <ErrorAlert error={error} />
      <Collapse>{result ? (
        <Alert
          variant={result.applied ? "success" : "default"}
          data-testid="fsrs-result"
        >
          {result.applied
            ? t("settings.fsrsApplied", {
                count: result.reviewCount,
                before: result.lossDefault.toFixed(3),
                after: result.lossTrained.toFixed(3),
              })
            : t("settings.fsrsNotApplied", { reason: result.reason })}
        </Alert>
      ) : null}</Collapse>
    </div>
  );
}

/** The state of the save of one panel: each panel stores its own part and shows its own result. */
function usePanelSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [done, setDone] = useState<{ at: number }>();
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      setError(undefined);
      setDone({ at: Date.now() });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, done, run };
}

/** The result of the save of a panel and its Save button (the accessible name says which panel). */
function PanelSave({ save, valid, label }: { save: ReturnType<typeof usePanelSave>; valid: boolean; label: string }) {
  const { t } = useTranslation();
  return (
    <>
      <ErrorAlert error={save.error} />
      <AutoAlert variant="success" watch={save.done}>
        {save.done ? t("settings.saved") : undefined}
      </AutoAlert>
      <div className="flex justify-end">
        <Button type="submit" busy={save.busy} disabled={!valid} aria-label={label}>
          {t("settings.savePanel")}
        </Button>
      </div>
    </>
  );
}

/** The own preferences: the switches store at once; the typed fields of a panel have its Save. */
export function SettingsForm() {
  const { t } = useTranslation();
  const { settings, save } = useSettings();
  const { user, system } = settings;
  const { all: registry } = useRegistry();
  const [draft, setDraft] = useState<UserSettings>(user);
  // text of the number field, so it can be empty or half typed
  const [words, setWords] = useState(String(user.maxLookupWords));
  const [newPerDay, setNewPerDay] = useState(String(user.reviewNewPerDay));
  const [maxPerDay, setMaxPerDay] = useState(String(user.reviewMaxPerDay));
  const [retention, setRetention] = useState(String(user.desiredRetention));
  const defaultSave = usePanelSave();
  const lookupSave = usePanelSave();
  const reviewSave = usePanelSave();

  const dictionaries = registry.flatMap((g) => g.dictionaries);
  const offByAdmin = (id: string) => !dictionaryOn(system.dictionaries, id);
  // the stored state: a switch changes it at once, so the panel has no draft of its own
  const on = (id: string) =>
    dictionaryOn(user.dictionaries, id) && !offByAdmin(id);
  const enabled = dictionaries.filter((d) => on(d.id));
  // the default is shown as the one that is on: an empty one stands for the first
  const defaultId = (
    enabled.find((d) => d.id === user.defaultDictionary) ?? enabled[0]
  )?.id;
  const n = Number(words);
  const wordsOk = Number.isInteger(n) && n >= 1 && n <= MAX_LOOKUP_WORDS;
  const perDay = Number(newPerDay);
  const perDayOk =
    newPerDay.trim() !== "" &&
    Number.isInteger(perDay) &&
    perDay >= 0 &&
    perDay <= MAX_REVIEW_NEW_PER_DAY;
  const maxPerDayN = Number(maxPerDay);
  const maxPerDayOk =
    maxPerDay.trim() !== "" &&
    Number.isInteger(maxPerDayN) &&
    maxPerDayN >= 0 &&
    maxPerDayN <= MAX_REVIEW_MAX_PER_DAY;
  const retentionN = Number(retention);
  const retentionOk =
    retention.trim() !== "" &&
    Number.isInteger(retentionN) &&
    retentionN >= MIN_DESIRED_RETENTION &&
    retentionN <= MAX_DESIRED_RETENTION;
  const fsrs = draft.reviewAlgorithm === "fsrs";
  // the retention only matters (and is only checked) while FSRS is chosen
  const lookupValid = wordsOk;
  const reviewValid = perDayOk && maxPerDayOk && (!fsrs || retentionOk);

  // a switch stores the saved state plus its own change; the default has to be one that is on
  function toggle(id: string, v: boolean) {
    const next = { ...user, dictionaries: { ...user.dictionaries, [id]: v } };
    const stillOn = (x: string) => dictionaryOn(next.dictionaries, x) && !offByAdmin(x);
    if (next.defaultDictionary && !stillOn(next.defaultDictionary)) next.defaultDictionary = dictionaries.find((d) => stillOn(d.id))?.id ?? "";
    return save(next);
  }

  // each panel stores only its own fields, on top of what is saved (an edit in another panel is not sent)
  const submit = (panel: ReturnType<typeof usePanelSave>, part: () => Partial<UserSettings>) => (ev: FormEvent) => {
    ev.preventDefault();
    void panel.run(() => save({ ...user, ...part() }));
  };
  const saveLookup = submit(lookupSave, () => ({
    maxLookupWords: n,
    deckName: draft.deckName.trim(),
  }));
  const saveReview = submit(reviewSave, () => ({
    reviewNewPerDay: perDay,
    reviewMaxPerDay: maxPerDayN,
    reviewAlgorithm: draft.reviewAlgorithm,
    desiredRetention: retentionOk ? retentionN : draft.desiredRetention,
  }));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.dictionaries")}</CardTitle>
          <CardDescription>{t("settings.dictionariesHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {registry.map((g) => (
            <div key={g.id} className="space-y-3" data-testid={`group-${g.id}`}>
              <h3 className="text-sm font-medium text-muted-foreground">
                {groupLabel(t, g.id)}
              </h3>
              {g.dictionaries.map((d) => (
                <DictionaryRow
                  key={d.id}
                  label={dictionaryLabel(t, d.id)}
                  checked={dictionaryOn(user.dictionaries, d.id)}
                  onSave={(v) => toggle(d.id, v)}
                  offByAdmin={offByAdmin(d.id)}
                  disabled={enabled.length === 1 && on(d.id)}
                />
              ))}
            </div>
          ))}
          {enabled.length <= 1 ? (
            <p className="text-sm text-destructive">{t("settings.oneOn")}</p>
          ) : null}
          <div className="space-y-2">
            <Label id="default-dictionary">{t("settings.default")}</Label>
            <div>
              <ToggleGroup
                type="single"
                aria-labelledby="default-dictionary"
                value={defaultId ?? ""}
                disabled={defaultSave.busy}
                onValueChange={(v) => v && void defaultSave.run(() => save({ ...user, defaultDictionary: v }))}
              >
                {enabled.map((d) => (
                  <ToggleGroupItem
                    key={d.id}
                    value={d.id}
                    className="w-auto px-3 text-sm"
                  >
                    {dictionaryLabel(t, d.id)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>
          <ErrorAlert error={defaultSave.error} />
        </CardContent>
      </Card>
      <form onSubmit={saveLookup}>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.lookupAndExport")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="max-words">{t("settings.maxWords")}</Label>
            <Input
              id="max-words"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_LOOKUP_WORDS}
              step={1}
              value={words}
              className="max-w-32"
              aria-invalid={!wordsOk || undefined}
              onChange={(e) => setWords(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.maxWordsHint", { max: MAX_LOOKUP_WORDS })}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="deck-default">{t("settings.deckName")}</Label>
            <Input
              id="deck-default"
              value={draft.deckName}
              maxLength={64}
              placeholder={DEFAULT_DECK}
              onChange={(e) =>
                setDraft((cur) => ({ ...cur, deckName: e.target.value }))
              }
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.deckNameHint")}
            </p>
          </div>
          <DictionaryRow
            label={t("settings.removeAfterExport")}
            hint={t("settings.removeAfterExportHint")}
            checked={user.removeAfterExport}
            onSave={(v) => save({ ...user, removeAfterExport: v })}
            offByAdmin={!system.removeAfterExport}
          />
          <DictionaryRow
            label={t("settings.freshDeck")}
            hint={t("settings.freshDeckHint")}
            checked={user.freshDeck}
            onSave={(v) => save({ ...user, freshDeck: v })}
            offByAdmin={false}
          />
          <PanelSave save={lookupSave} valid={lookupValid} label={t("settings.saveLookup")} />
        </CardContent>
      </Card>
      </form>
      <StorageCard />
      <form onSubmit={saveReview}>
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.reviewTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="review-new">{t("settings.reviewNewPerDay")}</Label>
            <Input
              id="review-new"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_REVIEW_NEW_PER_DAY}
              step={1}
              value={newPerDay}
              className="max-w-32"
              aria-invalid={!perDayOk || undefined}
              onChange={(e) => setNewPerDay(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.reviewNewPerDayHint", {
                max: MAX_REVIEW_NEW_PER_DAY,
              })}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="review-max">{t("settings.reviewMaxPerDay")}</Label>
            <Input
              id="review-max"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_REVIEW_MAX_PER_DAY}
              step={1}
              value={maxPerDay}
              className="max-w-32"
              aria-invalid={!maxPerDayOk || undefined}
              onChange={(e) => setMaxPerDay(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("settings.reviewMaxPerDayHint", {
                max: MAX_REVIEW_MAX_PER_DAY,
              })}
            </p>
          </div>
          <div className="space-y-2">
            <Label id="review-algorithm">{t("settings.reviewAlgorithm")}</Label>
            <div>
              <ToggleGroup
                type="single"
                aria-labelledby="review-algorithm"
                value={draft.reviewAlgorithm}
                onValueChange={(v) =>
                  v &&
                  setDraft((cur) => ({
                    ...cur,
                    reviewAlgorithm: v as ReviewAlgorithm,
                  }))
                }
              >
                <ToggleGroupItem value="sm2" className="w-auto px-3 text-sm">
                  {t("settings.reviewAlgorithmSm2")}
                </ToggleGroupItem>
                <ToggleGroupItem value="fsrs" className="w-auto px-3 text-sm">
                  {t("settings.reviewAlgorithmFsrs")}
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("settings.reviewAlgorithmHint")}
            </p>
          </div>
          {fsrs ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="desired-retention">
                  {t("settings.desiredRetention")}
                </Label>
                <Input
                  id="desired-retention"
                  type="number"
                  inputMode="numeric"
                  min={MIN_DESIRED_RETENTION}
                  max={MAX_DESIRED_RETENTION}
                  step={1}
                  value={retention}
                  className="max-w-32"
                  aria-invalid={!retentionOk || undefined}
                  onChange={(e) => setRetention(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.desiredRetentionHint", {
                    min: MIN_DESIRED_RETENTION,
                    max: MAX_DESIRED_RETENTION,
                  })}
                </p>
              </div>
              <FsrsParameters />
            </>
          ) : null}
          <PanelSave save={reviewSave} valid={reviewValid} label={t("settings.saveReview")} />
        </CardContent>
      </Card>
      </form>
    </div>
  );
}

/** Page of the preferences (menu item Settings). The form starts from the loaded settings. */
export function Settings() {
  const { t } = useTranslation();
  const { loaded } = useSettings();
  return (
    <>
      <PageTitle>{t("settings.title")}</PageTitle>
      {loaded ? <SettingsForm /> : <Loading label={t("common.loading")} />}
    </>
  );
}
