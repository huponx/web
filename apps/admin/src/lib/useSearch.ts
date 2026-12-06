import { useAuth } from "@huponx/auth-client";
import type { AutocompleteOption } from "@huponx/ui-kit";
import { useCallback } from "react";
import { ROUTES } from "../authz";
import { useIdentity } from "../api";
import type { User } from "../api";

export const userOption = (u: User): AutocompleteOption => ({ value: u.id, label: u.name || u.email, description: u.name ? u.email : undefined });

/** The search of the user fields: the users whose e-mail starts with the text or whose name has it (what the list of users finds), without doubles. */
export function useUserSearch(): (query: string) => Promise<AutocompleteOption[]> {
  const api = useIdentity();
  return useCallback(
    async (query: string) => {
      if (!query) return (await api.listUsers({})).users?.map(userOption) ?? [];
      const [byEmail, byName] = await Promise.all([api.listUsers({ email: query }), api.listUsers({ name: query })]);
      const seen = new Set<string>();
      return [...(byEmail.users ?? []), ...(byName.users ?? [])].filter((u) => !seen.has(u.id) && seen.add(u.id)).map(userOption);
    },
    [api],
  );
}

/** The search of the role fields: the roles whose name has the text (the value and the label are the name). */
export function useRoleSearch(): (query: string) => Promise<AutocompleteOption[]> {
  const api = useIdentity();
  const { can } = useAuth();
  const allowed = can(ROUTES.listRoles);
  return useCallback(async (query: string) => (allowed ? (await api.listRolesPage(query)).items.map((r) => ({ value: r.name, label: r.name, description: r.description || undefined })) : []), [api, allowed]);
}
