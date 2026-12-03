/**
 * Capabilities and routes of the gateway (routes.yaml) that the UI asks `can()` about: the gateway answers from its rules.
 * The whole app is gated by `integration.use` (integration:connection:use): the data comes from the records of the
 * integration service.
 */
export const ROUTES = {
  workspaces: "workspace.use",
  /** Link accounts at providers and read what they bring (integration:connection:use). */
  integrations: "integration.use",
} as const;
