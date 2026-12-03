import { allowedFor } from "@huponx/auth-client/src/testing";

// The rules (routes.yaml) behind the `can` keys of the test APPS: what the gateway checks to build `allowed` of /auth/me.
export const allowedOf = (perms: string[]) =>
  allowedFor(perms, {
    "GET /api/dictionary/saved": ["dictionary:word:read"],
    "bill.invoices": ["bill:invoice:read"],
    "finance.ledger": ["finance:ledger:read"],
    "billing.bills": ["billing:bill:read"],
    "integration.use": ["integration:connection:use"],
    "workspace.use": ["workspace:workspace:read"],
    "registrations.approve": ["identity:user:approve"],
  });
