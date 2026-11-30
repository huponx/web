/** Capabilities and routes of the gateway (routes.yaml) that the UI asks `can()` about: the gateway answers from its rules. */
export const ROUTES = {
  workspaces: "workspace.use",
  ledger: "finance.ledger",
  write: "POST /api/finance/workspaces/{workspace_id}/transactions",
  budgets: "PUT /api/finance/workspaces/{workspace_id}/budgets/workspace",
} as const;
