import { useAuth } from "@huponx/auth-client";
import { PageTitle } from "@huponx/ui-kit";
import { workspaceApi, WorkspaceSettings } from "@huponx/workspace-client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useFinanceContext } from "../context";
import { useWorkspaceLabels } from "../workspaceLabels";
import { useWorkspace } from "@huponx/workspace-client";

/** Members, roles, invitations, rename, leave and delete of the workspace (the screens of @huponx/workspace-client). */
export function WorkspacePage() {
  const { t } = useTranslation();
  const { client } = useAuth();
  const { workspace, userId } = useFinanceContext();
  const { reload, workspaces, select } = useWorkspace();
  const api = useMemo(() => workspaceApi(client), [client]);
  const labels = useWorkspaceLabels();
  const go = useNavigate();
  return (
    <>
      <PageTitle>{workspace.kind === "personal" ? t("workspace.personalName") : workspace.name}</PageTitle>
      <WorkspaceSettings
        api={api}
        workspace={workspace}
        userId={userId}
        labels={labels}
        onChanged={(what) => {
          reload();
          if (what === "left" || what === "deleted") {
            // the list is stale until reload lands, so go to the personal workspace directly instead of through Landing
            const personal = workspaces.find((w) => w.kind === "personal");
            if (personal) {
              select(personal.id); // stores it as the last workspace; it keeps the section, which the next line replaces
              go(`/w/${personal.id}/dashboard`);
            } else go("/");
          }
        }}
      />
    </>
  );
}
