import { workspaceLabels } from "@huponx/workspace-client";
import type { WorkspaceLabels } from "@huponx/workspace-client";
import { useTranslation } from "react-i18next";

/** The texts of the screens of @huponx/workspace-client in the language of the app. */
export function useWorkspaceLabels(): WorkspaceLabels {
  const { t } = useTranslation();
  return workspaceLabels(t);
}
