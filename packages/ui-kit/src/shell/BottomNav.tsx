import type { ComponentType } from "react";
import { cn } from "../lib/cn";
import type { NavItem, ShellLink } from "./types";

export interface BottomNavAction {
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  onClick: () => void;
  testId?: string;
}

export interface BottomNavProps {
  /** The destinations, left to right; the action sits in the middle of them. */
  items: NavItem[];
  /** The raised button in the middle (a "+"). Without it the bar is only the destinations. */
  action?: BottomNavAction;
  link: ShellLink;
  label: string;
}

/**
 * The bar at the bottom of a phone: icon and name for each destination (44 px targets), a raised round action in the
 * middle. Hidden from `md` up, where the sidebar is. Pass it as `bottomBar` of the `AppShell`.
 */
export function BottomNav({ items, action, link: Link, label }: BottomNavProps) {
  const half = Math.ceil(items.length / 2);
  const left = action ? items.slice(0, half) : items;
  const right = action ? items.slice(half) : [];
  const cell = (it: NavItem) => {
    const Icon = it.icon;
    return (
      <li key={it.to} className="min-w-0 flex-1">
        <Link
          to={it.to}
          end={it.end}
          data-testid={it.testId}
          className={({ isActive }) =>
            cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] leading-tight text-muted-foreground outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
              isActive && "font-medium text-foreground",
            )
          }
        >
          <Icon className="size-5" aria-hidden="true" />
          <span className="max-w-full truncate">{it.label}</span>
        </Link>
      </li>
    );
  };
  const ActionIcon = action?.icon;
  return (
    <nav aria-label={label} className="ui-glass border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="flex items-stretch">
        {left.map(cell)}
        {action && ActionIcon ? (
          <li className="flex flex-1 items-center justify-center">
            <button
              type="button"
              data-testid={action.testId}
              aria-label={action.label}
              title={action.label}
              onClick={action.onClick}
              className="-mt-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg outline-none transition-transform active:scale-95 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <ActionIcon className="size-6" aria-hidden="true" />
            </button>
          </li>
        ) : null}
        {right.map(cell)}
      </ul>
    </nav>
  );
}
