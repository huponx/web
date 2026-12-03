import { PageTitle } from "@huponx/ui-kit";
import type { Workspace, WorkspaceApi } from "./api";
import type { WorkspaceLabels } from "./labels";
import { useWorkspace } from "./provider";
import { WorkspaceSettings } from "./screens";

export interface WorkspacePageProps {
  api: WorkspaceApi;
  workspace: Workspace;
  userId: string;
  labels: WorkspaceLabels;
  /** After the user left or deleted the workspace: the app opens another one (the personal one, when the list has it). */
  onGone: (personalId?: string) => void;
}

/** Members, roles, invitations, rename, leave and delete of the workspace. The router is the app's: it moves in `onGone`. */
export function WorkspacePage({ api, workspace, userId, labels, onGone }: WorkspacePageProps) {
  const { reload, workspaces, select } = useWorkspace();
  return (
    <>
      <PageTitle>{workspace.kind === "personal" ? labels.personalName : workspace.name}</PageTitle>
      <WorkspaceSettings
        api={api}
        workspace={workspace}
        userId={userId}
        labels={labels}
        onChanged={(what) => {
          reload();
          if (what === "left" || what === "deleted") {
            // the list is stale until reload lands, so the personal workspace is found in the one at hand
            const personal = workspaces.find((w) => w.kind === "personal");
            if (personal) select(personal.id); // stores it as the last workspace
            onGone(personal?.id);
          }
        }}
      />
    </>
  );
}
