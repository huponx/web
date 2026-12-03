import { Plus, Trash2, UserRoundSearch } from "lucide-react";
import { useState } from "react";
import { InlineMessage } from "./inline-message";
import { DataTable, TextField } from "./page-parts";
import { Button } from "./ui/button";

/** A user that has a value of their own. */
export interface UserOverrideRow {
  userId: string;
  name: string;
  email: string;
  value: number;
  /** What the user uses now, to see how a lower value lands; omitted when unknown. */
  used?: number;
}

/** A user found by the search, to give them a value. */
export interface UserOverrideUser {
  id: string;
  name: string;
  email: string;
}

/** The texts of the table; the kit has no i18n, the app passes them translated (English is the default). */
export interface UserOverrideLabels {
  user: string;
  value: string;
  used: string;
  actions: string;
  empty: string;
  search: string;
  searchHint: string;
  noResults: string;
  add: string;
  save: string;
  remove: string;
  /** The value for everybody, shown above the table. */
  everybody: (value: number) => string;
  /** The range of the value, under the field. */
  range: (min: number, max: number) => string;
  removeAria: (name: string) => string;
  saveAria: (name: string) => string;
  pickAria: (name: string) => string;
}

export const defaultUserOverrideLabels: UserOverrideLabels = {
  user: "User",
  value: "Limit",
  used: "In use",
  actions: "Actions",
  empty: "No user has a limit of their own.",
  search: "Find a user",
  searchHint: "Type a name or an e-mail and press Enter.",
  noResults: "No user found.",
  add: "Set a limit",
  save: "Save",
  remove: "Remove",
  everybody: (v) => `Everybody else: ${v}`,
  range: (min, max) => `From ${min} to ${max}`,
  removeAria: (n) => `Remove the limit of ${n}`,
  saveAria: (n) => `Save the limit of ${n}`,
  pickAria: (n) => `Choose ${n}`,
};

export interface UserOverrideTableProps {
  labels?: Partial<UserOverrideLabels>;
  /** The value that applies to a user without one of their own. */
  defaultValue: number;
  rows: UserOverrideRow[];
  min: number;
  max: number;
  /** May set and remove values. */
  canWrite: boolean;
  searchUsers: (query: string) => Promise<UserOverrideUser[]>;
  /** Each callback may reject: the error shows under the table. */
  onSet: (userId: string, value: number) => Promise<void> | void;
  onClear: (userId: string) => Promise<void> | void;
}

function Row({
  row,
  l,
  min,
  max,
  canWrite,
  onSet,
  onClear,
  run,
}: { row: UserOverrideRow; l: UserOverrideLabels; min: number; max: number; canWrite: boolean } & Pick<UserOverrideTableProps, "onSet" | "onClear"> & { run: (fn: () => Promise<void> | void) => Promise<void> }) {
  const [draft, setDraft] = useState(String(row.value));
  const n = Number(draft);
  const valid = Number.isInteger(n) && n >= min && n <= max;
  return (
    <span className="flex items-center justify-end gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        disabled={!canWrite}
        aria-label={`${l.value}: ${row.name}`}
        onChange={(e) => setDraft(e.target.value)}
        className="h-9 w-20 rounded-md border bg-transparent px-2 text-sm tabular-nums disabled:opacity-60"
      />
      {canWrite ? (
        <>
          <Button size="sm" variant="outline" disabled={!valid || n === row.value} onClick={() => void run(() => onSet(row.userId, n))} aria-label={l.saveAria(row.name)}>
            {l.save}
          </Button>
          <Button size="sm" variant="destructive" onClick={() => void run(() => onClear(row.userId))} aria-label={l.removeAria(row.name)}>
            <Trash2 aria-hidden="true" />
            <span className="max-sm:sr-only">{l.remove}</span>
          </Button>
        </>
      ) : null}
    </span>
  );
}

/**
 * A value that applies to everybody and can be overridden for single users: the users that have their own value, how
 * much each one uses, a search to give another user a value. It knows no API: the app passes the rows and the callbacks.
 */
export function UserOverrideTable({ labels, defaultValue, rows, min, max, canWrite, searchUsers, onSet, onClear }: UserOverrideTableProps) {
  const l = { ...defaultUserOverrideLabels, ...labels };
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<UserOverrideUser[]>();
  const [picked, setPicked] = useState<UserOverrideUser>();
  const [value, setValue] = useState(String(defaultValue));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void> | void) {
    setBusy(true);
    try {
      await fn();
      setError(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const n = Number(value);
  const valid = Number.isInteger(n) && n >= min && n <= max;

  return (
    <div className="flex flex-col gap-4" data-testid="user-overrides">
      <p className="text-sm text-muted-foreground" data-testid="override-default">
        {l.everybody(defaultValue)}
      </p>
      {rows.length ? (
        <DataTable<UserOverrideRow>
          rows={rows}
          rowKey={(r) => r.userId}
          columns={[
            {
              header: l.user,
              cell: (r) => (
                <div className="flex flex-col">
                  <strong>{r.name || r.email}</strong>
                  {r.name ? <span className="text-xs text-muted-foreground">{r.email}</span> : null}
                </div>
              ),
            },
            { header: l.used, cell: (r) => (r.used === undefined ? "—" : <span className="tabular-nums">{r.used}</span>) },
            { header: l.value, className: "text-right", cell: (r) => <Row key={`${r.userId}:${r.value}`} row={r} l={l} min={min} max={max} canWrite={canWrite} onSet={onSet} onClear={onClear} run={run} /> },
          ]}
        />
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="override-empty">
          {l.empty}
        </p>
      )}
      {error ? (
        <InlineMessage tone="error" size="sm" data-testid="override-error">
          {error}
        </InlineMessage>
      ) : null}

      {canWrite ? (
        <form
          className="flex flex-col gap-3 rounded-lg border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              setFound(await searchUsers(query.trim()));
              setPicked(undefined);
            });
          }}
        >
          <TextField label={l.search} hint={l.searchHint} value={query} onChange={(e) => setQuery(e.target.value)} clearable={false} />
          {found && !found.length ? (
            <p className="text-sm text-muted-foreground" data-testid="override-none">
              {l.noResults}
            </p>
          ) : null}
          {found?.length ? (
            <ul className="flex flex-col divide-y rounded-md border" data-testid="override-results">
              {found.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent/50 aria-pressed:bg-accent"
                    aria-pressed={picked?.id === u.id}
                    aria-label={l.pickAria(u.name || u.email)}
                    onClick={() => setPicked(u)}
                  >
                    <strong>{u.name || u.email}</strong>
                    {u.name ? <span className="text-xs text-muted-foreground">{u.email}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {picked ? (
            <div className="flex flex-wrap items-end gap-3" data-testid="override-new">
              <div className="w-28">
                <TextField label={l.value} type="number" inputMode="numeric" min={min} max={max} value={value} clearable={false} hint={l.range(min, max)} onChange={(e) => setValue(e.target.value)} />
              </div>
              <Button
                type="button"
                busy={busy}
                disabled={!valid}
                onClick={() =>
                  void run(async () => {
                    await onSet(picked.id, n);
                    setPicked(undefined);
                    setFound(undefined);
                    setQuery("");
                  })
                }
              >
                <Plus aria-hidden="true" />
                {l.add}
              </Button>
            </div>
          ) : null}
          <Button type="submit" variant="outline" className="self-start" busy={busy}>
            <UserRoundSearch aria-hidden="true" />
            {l.search}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
