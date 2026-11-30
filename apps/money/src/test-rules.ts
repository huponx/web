import { allowedFor } from "@huponx/auth-client/src/testing";
import { ROUTES as R } from "./authz";

// The rule of each key (routes.yaml): what the gateway checks to build `allowed` of /auth/me.
export const allowedOf = (perms: string[]) =>
  allowedFor(perms, {
    [R.workspaces]: ["workspace:workspace:read"],
    [R.ledger]: ["finance:ledger:read"],
    [R.write]: ["finance:ledger:write"],
    [R.budgets]: ["finance:ledger:write"],
    "GET /api/notifications": [],
  });
