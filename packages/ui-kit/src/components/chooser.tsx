import { useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/cn";

export interface ChooserOption {
  /** What is stored when the tile is chosen; an empty key is how a caller makes its "Default". */
  key: string;
  /** The name: for a screen reader and as the tooltip (the tile itself shows `render`). */
  label: string;
  render: ReactNode;
}

/**
 * A radio group of square tiles (icons, colours): one is chosen, each has a 44px target. `preview` sits next to the legend.
 * From the keyboard it is one stop for Tab (the chosen tile, else the first); the arrow keys move to the next or the previous
 * tile and choose it, going round at the ends; Home and End go to the first and the last.
 */
export function Chooser({ legend, value, onChange, options, preview, className }: { legend: string; value: string; onChange: (key: string) => void; options: ChooserOption[]; preview?: ReactNode; className?: string }) {
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = options.findIndex((o) => o.key === value);
  const stop = chosen === -1 ? 0 : chosen;

  function move(e: KeyboardEvent<HTMLDivElement>) {
    const at = tiles.current.indexOf(e.target as HTMLButtonElement);
    if (at === -1) return;
    const last = options.length - 1;
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (at === last ? 0 : at + 1) : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (at === 0 ? last : at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (to === -1) return;
    e.preventDefault();
    tiles.current[to]?.focus();
    onChange(options[to]!.key);
  }

  return (
    <fieldset className={cn("flex flex-col gap-2", className)}>
      <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
        {legend}
        {preview}
      </legend>
      <div role="radiogroup" aria-label={legend} onKeyDown={move} className="flex flex-wrap gap-1.5">
        {options.map((o, i) => (
          <button
            key={o.key}
            ref={(el) => {
              tiles.current[i] = el;
            }}
            type="button"
            role="radio"
            tabIndex={i === stop ? 0 : -1}
            aria-checked={value === o.key}
            aria-label={o.label}
            title={o.label}
            onClick={() => onChange(o.key)}
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-lg border outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
              value === o.key && "border-primary ring-2 ring-primary",
            )}
          >
            {o.render}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
