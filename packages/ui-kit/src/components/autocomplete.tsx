import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/cn";
import { ClearButton } from "./clear-button";
import { InlineMessage } from "./inline-message";
import { useUiMessages } from "./messages";
import { Badge } from "./ui/badge";
import { Label } from "./ui/label";

export interface AutocompleteOption {
  /** What the caller stores (an id). */
  value: string;
  /** What the user reads and searches by (a name). */
  label: string;
  /** A second line under the label (an e-mail address). */
  description?: string;
}

interface AutocompleteBase {
  label: string;
  hint?: string;
  error?: string;
  /** The label stays for screen readers only. */
  hideLabel?: boolean;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Finds the options for what was typed (an empty text asks for the first suggestions). Called after `debounceMs` of no typing. */
  search: (query: string) => Promise<AutocompleteOption[]>;
  debounceMs?: number;
  /** The text when nothing matches (default: the kit's "Nothing to show."). */
  noResults?: string;
  /** The text while the search runs (default: the kit's "Loading…"). */
  searching?: string;
}

/** The state both fields share: the text, the list, the highlighted option and the keyboard. */
function useCombo({ search, debounceMs = 250, taken, onPick, closeOnPick }: { search: AutocompleteBase["search"]; debounceMs?: number; taken: string[]; onPick: (o: AutocompleteOption) => void; closeOnPick: boolean }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState<AutocompleteOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const searchRef = useRef(search);
  searchRef.current = search;

  useEffect(() => {
    if (!open) return;
    let stale = false;
    setLoading(true);
    const timer = setTimeout(
      () => {
        searchRef.current(text.trim()).then(
          (r) => {
            if (stale) return;
            setRaw(r);
            setFailed(false);
            setLoading(false);
            setActive(0);
          },
          () => {
            if (stale) return;
            setRaw([]);
            setFailed(true);
            setLoading(false);
          },
        );
      },
      text ? debounceMs : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, open, debounceMs]);

  const options = raw.filter((o) => !taken.includes(o.value));
  function pick(o: AutocompleteOption) {
    onPick(o);
    setText("");
    if (closeOnPick) setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>, extra?: (e: KeyboardEvent<HTMLInputElement>) => boolean) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      if (options.length) setActive((a) => (e.key === "ArrowDown" ? (a + 1) % options.length : (a - 1 + options.length) % options.length));
    } else if (e.key === "Enter") {
      // Enter chooses the highlighted option; with the list closed it is the Enter of the form
      if (open && options[active]) {
        e.preventDefault();
        pick(options[active]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    } else if (extra?.(e)) {
      return;
    }
  }

  return { text, setText, open, setOpen, options, loading, failed, active, setActive, pick, onKeyDown };
}

function Frame({ id, label, hint, error, hideLabel, className, children }: Pick<AutocompleteBase, "label" | "hint" | "error" | "hideLabel" | "className"> & { id: string; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <InlineMessage tone="error">{error}</InlineMessage> : null}
    </div>
  );
}

function Listbox({ id, combo, noResults, searching }: { id: string; combo: Pick<ReturnType<typeof useCombo>, "options" | "loading" | "failed" | "active" | "setActive" | "pick" | "open">; noResults?: string; searching?: string }) {
  const m = useUiMessages();
  if (!combo.open) return null;
  const status = combo.loading && combo.options.length === 0 ? (searching ?? m.loading) : combo.failed ? m.somethingWrong : combo.options.length === 0 ? (noResults ?? m.empty) : undefined;
  return (
    <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-auto rounded-md border bg-popover text-popover-foreground shadow-md">
      {status ? (
        <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
          {status}
        </p>
      ) : (
        <ul id={id} role="listbox" className="py-1">
          {combo.options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === combo.active}
              // mousedown, not click: the input must not lose its focus (that closes the list) before the choice is made
              onMouseDown={(e) => {
                e.preventDefault();
                combo.pick(o);
              }}
              onMouseMove={() => combo.setActive(i)}
              className={cn("flex cursor-pointer flex-col px-3 py-1.5 text-sm", i === combo.active && "bg-accent text-accent-foreground")}
            >
              <span className="truncate">{o.label}</span>
              {o.description ? <span className="truncate text-xs text-muted-foreground">{o.description}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const inputClass = "min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-sm";
const boxClass =
  "relative flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1 shadow-xs transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 has-[:disabled]:opacity-50 has-[[aria-invalid=true]]:border-destructive";

/**
 * A text field that suggests while the user types (the options come from `search`, e.g. the API) and stores the
 * chosen one: `value` is the option (its label is shown), `onChange` gets the option or null when it is cleared.
 * Arrow keys move in the list, Enter chooses, Escape closes it.
 */
export function Autocomplete({ value, onChange, placeholder, disabled, id: given, debounceMs, search, noResults, searching, ...frame }: AutocompleteBase & { value: AutocompleteOption | null; onChange: (o: AutocompleteOption | null) => void }) {
  const gen = useId();
  const id = given ?? gen;
  const listId = `${id}-list`;
  const m = useUiMessages();
  const [editing, setEditing] = useState(false);
  const combo = useCombo({
    search,
    debounceMs,
    taken: [],
    closeOnPick: true,
    onPick: (o) => {
      onChange(o);
      setEditing(false);
    },
  });
  const shown = editing ? combo.text : (value?.label ?? "");
  return (
    <Frame id={id} {...frame}>
      <div className={boxClass} onBlur={() => (setEditing(false), combo.setOpen(false), combo.setText(""))}>
        <input
          id={id}
          role="combobox"
          aria-expanded={combo.open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={combo.open && combo.options[combo.active] ? `${listId}-${combo.active}` : undefined}
          aria-invalid={frame.error ? true : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={shown}
          className={cn(inputClass, value && !disabled && "pr-6")}
          onFocus={() => combo.setOpen(true)}
          onChange={(e) => {
            setEditing(true);
            combo.setText(e.target.value);
            combo.setOpen(true);
          }}
          onKeyDown={(e) => combo.onKeyDown(e)}
        />
        {value && !disabled ? (
          <ClearButton
            label={m.clearField(frame.label)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange(null);
              setEditing(false);
              combo.setText("");
            }}
          />
        ) : null}
        <Listbox id={listId} combo={combo} noResults={noResults} searching={searching} />
      </div>
    </Frame>
  );
}

/**
 * The same for several: the chosen options are chips in the field (each with its remove button, and Backspace on an
 * empty text removes the last); an option already chosen is no longer offered.
 */
export function MultiAutocomplete({
  value,
  onChange,
  placeholder,
  disabled,
  id: given,
  debounceMs,
  search,
  noResults,
  searching,
  removeLabel = (label) => `Remove ${label}`,
  ...frame
}: AutocompleteBase & { value: AutocompleteOption[]; onChange: (o: AutocompleteOption[]) => void; removeLabel?: (label: string) => string }) {
  const gen = useId();
  const id = given ?? gen;
  const listId = `${id}-list`;
  const combo = useCombo({
    search,
    debounceMs,
    taken: value.map((o) => o.value),
    closeOnPick: false,
    onPick: (o) => onChange([...value, o]),
  });
  return (
    <Frame id={id} {...frame}>
      <div className={boxClass} onBlur={() => (combo.setOpen(false), combo.setText(""))}>
        {value.map((o) => (
          <Badge key={o.value} variant="secondary" className="gap-1 pr-1" title={o.description}>
            <span className="max-w-48 truncate">{o.label}</span>
            {disabled ? null : (
              <button
                type="button"
                aria-label={removeLabel(o.label)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(value.filter((x) => x.value !== o.value))}
                className="rounded-sm p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </Badge>
        ))}
        <input
          id={id}
          role="combobox"
          aria-expanded={combo.open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={combo.open && combo.options[combo.active] ? `${listId}-${combo.active}` : undefined}
          aria-invalid={frame.error ? true : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={value.length ? undefined : placeholder}
          value={combo.text}
          className={cn(inputClass, "min-w-24 py-0.5")}
          onFocus={() => combo.setOpen(true)}
          onChange={(e) => {
            combo.setText(e.target.value);
            combo.setOpen(true);
          }}
          onKeyDown={(e) =>
            combo.onKeyDown(e, (ev) => {
              if (ev.key === "Backspace" && combo.text === "" && value.length) {
                onChange(value.slice(0, -1));
                return true;
              }
              return false;
            })
          }
        />
        <Listbox id={listId} combo={combo} noResults={noResults} searching={searching} />
      </div>
    </Frame>
  );
}
