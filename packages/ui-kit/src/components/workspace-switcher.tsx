import { Check, ChevronsUpDown, Plus, User, Users } from "lucide-react";
import { cn } from "../lib/cn";
import { Badge } from "./ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

export interface SwitcherWorkspace {
  id: string;
  kind: "personal" | "family";
  /** The name to show (the app names a personal workspace in the language of the user). */
  name: string;
}

export interface WorkspaceSwitcherLabels {
  /** aria-label of the button ("Switch workspace"). */
  switch: string;
  personal: string;
  families: string;
  create: string;
}

export interface WorkspaceSwitcherProps {
  workspaces: SwitcherWorkspace[];
  activeId: string;
  onSelect: (id: string) => void;
  /** "New family": absent, no entry. */
  onCreate?: () => void;
  labels: WorkspaceSwitcherLabels;
  /** The sidebar is collapsed: only the icon, the name in a tooltip. */
  collapsed?: boolean;
  className?: string;
}

function Icon({ kind, className }: { kind: "personal" | "family"; className?: string }) {
  const I = kind === "family" ? Users : User;
  return <I className={cn("size-4 shrink-0", className)} aria-hidden="true" />;
}

/**
 * The workspace of the user: the active one on a button, the others (personal first, then the families) in a menu with a
 * check on the active one. Generic: any app that keeps data in workspaces puts it in `sidebarTop` of the shell.
 */
export function WorkspaceSwitcher({ workspaces, activeId, onSelect, onCreate, labels, collapsed = false, className }: WorkspaceSwitcherProps) {
  const active = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  const personal = workspaces.filter((w) => w.kind === "personal");
  const families = workspaces.filter((w) => w.kind === "family");
  const item = (w: SwitcherWorkspace) => (
    <DropdownMenuItem key={w.id} onSelect={() => onSelect(w.id)} data-testid={`workspace-${w.id}`}>
      <Icon kind={w.kind} />
      <span className="flex-1 truncate">{w.name}</span>
      {w.id === active?.id ? <Check className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /> : null}
    </DropdownMenuItem>
  );
  const trigger = (
    <button
      type="button"
      aria-label={`${labels.switch}: ${active?.name ?? ""}`}
      data-testid="workspace-switcher"
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-md border border-sidebar-border bg-sidebar-accent/40 px-3 text-sm outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
        collapsed && "justify-center px-0",
      )}
    >
      {active ? <Icon kind={active.kind} /> : null}
      {collapsed ? null : (
        <>
          <span className="flex-1 truncate text-left font-medium">{active?.name}</span>
          {active ? (
            <Badge className="shrink-0 font-normal">{active.kind === "family" ? labels.families.replace(/s$/, "") : labels.personal}</Badge>
          ) : null}
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
        </>
      )}
    </button>
  );
  return (
    <div className={cn("p-2", className)}>
      <DropdownMenu>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">{active?.name}</TooltipContent>
          </Tooltip>
        ) : (
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="start" className="min-w-56">
          {personal.length > 0 ? (
            <>
              <DropdownMenuLabel>{labels.personal}</DropdownMenuLabel>
              {personal.map(item)}
            </>
          ) : null}
          {families.length > 0 ? (
            <>
              {personal.length > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuLabel>{labels.families}</DropdownMenuLabel>
              {families.map(item)}
            </>
          ) : null}
          {onCreate ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onCreate} data-testid="workspace-create">
                <Plus className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                {labels.create}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
