/**
 * The address of an app with the workspace the user is looking at in the portal. The apps are other origins
 * (money., bill., ...): they do not see what the portal remembers (localStorage is per origin), so the choice
 * goes in the address and the app opens that workspace (`?workspace=<id>`) instead of the personal one.
 */
export function withWorkspace(url: string, workspaceId?: string): string {
  if (!workspaceId) return url;
  try {
    const u = new URL(url);
    u.searchParams.set("workspace", workspaceId);
    return u.toString();
  } catch {
    // a relative address: the query is added by hand
    return `${url}${url.includes("?") ? "&" : "?"}workspace=${encodeURIComponent(workspaceId)}`;
  }
}
