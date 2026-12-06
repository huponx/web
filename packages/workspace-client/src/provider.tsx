import { useLoad } from "@huponx/ui-kit";
import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import type { Workspace, WorkspaceApi } from "./api";

export interface WorkspaceContextValue {
  workspaces: Workspace[];
  /** The workspace the page is about (the one of the URL); undefined while nothing is chosen or it is not the user's. */
  active?: Workspace;
  loading: boolean;
  error: unknown;
  /** Reads the list again (after a family was created, left, deleted). */
  reload: () => void;
  /** Moves the app to another workspace: the URL changes, so every page is keyed by it. */
  select: (id: string) => void;
}

const Context = createContext<WorkspaceContextValue | undefined>(undefined);

const lastKey = (userId: string) => `workspace:last:${userId}`;

/** The workspace last used by the user in this browser (a convenience, never authoritative). */
export function lastWorkspace(userId: string): string | undefined {
  try {
    return window.localStorage.getItem(lastKey(userId)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Remembers the workspace of the user in this browser (the next visit of the app opens it). */
export function rememberWorkspace(userId: string, id: string): void {
  try {
    window.localStorage.setItem(lastKey(userId), id);
  } catch {
    // the choice is then forgotten when the tab closes
  }
}

/**
 * The workspace an app opens on its landing page: the one named by `?workspace=<id>` when it is the user's (the
 * portal links to the apps this way, since each app is another origin and does not see the portal's memory), else the
 * last used one, else the personal one. What the link names is remembered.
 */
export function landingWorkspace(list: Workspace[], userId: string | undefined, search: string): Workspace | undefined {
  const asked = new URLSearchParams(search).get("workspace");
  const named = asked ? list.find((w) => w.id === asked) : undefined;
  if (named) {
    if (userId) rememberWorkspace(userId, named.id);
    return named;
  }
  return defaultWorkspace(list, userId ? lastWorkspace(userId) : undefined);
}

/** The workspace to open when the URL names none: the last used one if it is still the user's, else the personal one. */
export function defaultWorkspace(list: Workspace[], last?: string): Workspace | undefined {
  return list.find((w) => w.id === last) ?? list.find((w) => w.kind === "personal") ?? list[0];
}

export interface WorkspaceProviderProps {
  api: WorkspaceApi;
  userId: string;
  /** The id in the URL of the app; the provider does not know the router. */
  activeId?: string;
  /** Called with the id of the workspace chosen in the switcher: the app navigates. */
  onSwitch: (id: string) => void;
  children: ReactNode;
}

/** Loads the workspaces of the user (the personal one is created by the service on the first call) and says which is active. */
export function WorkspaceProvider({ api, userId, activeId, onSwitch, children }: WorkspaceProviderProps) {
  const { data, error, loading, reload } = useLoad(() => api.list(), [api]);
  const select = useCallback(
    (id: string) => {
      rememberWorkspace(userId, id);
      onSwitch(id);
    },
    [userId, onSwitch],
  );
  const value = useMemo<WorkspaceContextValue>(() => ({ workspaces: data ?? [], active: data?.find((w) => w.id === activeId), loading, error, reload, select }), [data, activeId, loading, error, reload, select]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const v = useContext(Context);
  if (!v) throw new Error("useWorkspace needs a WorkspaceProvider");
  return v;
}

/** The workspaces when there is a provider, else undefined: for an app whose users may lack the permission that gives them one. */
export function useOptionalWorkspace(): WorkspaceContextValue | undefined {
  return useContext(Context);
}
