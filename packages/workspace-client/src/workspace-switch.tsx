import { WorkspaceSwitcher } from "@huponx/ui-kit";
import { useState } from "react";
import type { WorkspaceApi } from "./api";
import type { WorkspaceLabels } from "./labels";
import { useWorkspace } from "./provider";
import { CreateFamilyDialog } from "./screens";

export interface WorkspaceSidebarSwitchProps {
  api: WorkspaceApi;
  labels: WorkspaceLabels;
  collapsed?: boolean;
  /** The workspace to show as chosen when the page names none (the portal's pages outside a workspace); else the active one. */
  activeId?: string;
}

/** The switcher of the sidebar with its "New family" dialog: it reads the list and the active workspace from the provider. */
export function WorkspaceSidebarSwitch({ api, labels, collapsed, activeId }: WorkspaceSidebarSwitchProps) {
  const ws = useWorkspace();
  const [creating, setCreating] = useState(false);
  const switchable = ws.workspaces.map((w) => ({ id: w.id, kind: w.kind, name: w.kind === "personal" ? labels.personalName : w.name }));
  return (
    <>
      <WorkspaceSwitcher workspaces={switchable} activeId={activeId ?? ws.active?.id ?? ""} onSelect={ws.select} onCreate={() => setCreating(true)} labels={labels.switcher} collapsed={collapsed} />
      <CreateFamilyDialog
        api={api}
        labels={labels}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(w) => {
          setCreating(false);
          ws.reload();
          ws.select(w.id);
        }}
      />
    </>
  );
}
