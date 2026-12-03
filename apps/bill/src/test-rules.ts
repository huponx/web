import { allowedFor } from "@huponx/auth-client/src/testing";
import { ROUTES as R } from "./authz";

// The rule of each key (routes.yaml): what the gateway checks to build `allowed` of /auth/me.
export const allowedOf = (perms: string[]) =>
  allowedFor(perms, {
    [R.workspaces]: ["workspace:workspace:read"],
    [R.bills]: ["billing:bill:read"],
    [R.write]: ["billing:bill:write"],
    [R.templates]: ["billing:template:write"],
    [R.integrations]: ["integration:connection:use"],
    "GET /api/notifications": [],
  });
