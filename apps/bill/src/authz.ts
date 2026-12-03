/**
 * Capabilities and routes of the gateway (routes.yaml) that the UI asks `can()` about: the gateway answers from its rules.
 * `billing.*` are the capabilities of gatekeeper/routes.yaml (billing:bill:read, billing:bill:write, billing:template:write).
 */
export const ROUTES = {
  workspaces: "workspace.use",
  bills: "billing.bills",
  write: "billing.write",
  templates: "billing.templates",
  /** Link accounts at providers (integration:connection:use). */
  integrations: "integration.use",
} as const;
