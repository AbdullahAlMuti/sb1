import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@repo/api-client/supabase/client";
import { keys } from "@/core/data/keys";
import { useAdminMutation } from "@/core/data/mutate";
import { list } from "@/core/data/resource";
import { saveVersioned } from "@/core/settings/appConfig";

export interface TemplateValue {
  name: string;
  description: string;
  html: string;
  is_active: boolean;
  is_default: boolean;
  /** Empty: open to every plan. */
  plan_ids: string[];
}
export interface Template extends TemplateValue {
  id: string;
  updated_at: string;
}

export function useTemplates() {
  return useQuery({
    queryKey: keys.listingTemplates.list(),
    queryFn: async () =>
      (await list<Template>("listing_templates", { select: "id, name, description, html, is_active, is_default, plan_ids, updated_at", order: { column: "created_at", ascending: true } })).rows,
  });
}

/** How many customers list with it. Whoever never chose one uses the default. */
export function useTemplateUsers(template: Template | undefined) {
  return useQuery({
    queryKey: [...keys.listingTemplates.detail(template?.id ?? ""), "users", template?.is_default],
    enabled: !!template,
    queryFn: async () => {
      const chosen = "settings->>selected_listing_template_id";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- filters inside a json column are not typed
      const query = (supabase.from("profiles") as any).select("id", { count: "exact", head: true });
      const { count, error } = await (template!.is_default ? query.or(`${chosen}.eq.${template!.id},${chosen}.is.null`) : query.eq(chosen, template!.id));
      if (error) throw error;
      return (count as number | null) ?? 0;
    },
  });
}

export function useSaveTemplate(onSaved: (id: string) => void) {
  const queryClient = useQueryClient();
  return useAdminMutation<{ id: string | null; value: TemplateValue; base: string | null }, string>(
    async ({ id, value, base }) => {
      const savedId = await saveVersioned<string>("save_listing_template_admin", { p_id: id, p_value: value, p_version: base });
      await queryClient.invalidateQueries({ queryKey: keys.listingTemplates.all });
      return savedId;
    },
    { invalidate: [keys.audit.all], successMessage: "Saved. New listings follow it.", onSuccess: onSaved },
  );
}
