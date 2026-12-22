import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@repo/api-client/supabase/client";
import { keys } from "@/core/data/keys";
import { useAdminMutation } from "@/core/data/mutate";
import { ChangedElsewhere } from "./draft";
import type { SettingRef } from "./store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- not in the generated types
const db = supabase as any;

export type ConfigKey = "ebay_menu" | "pricing_defaults" | "extension";
export const configRef = (key: ConfigKey): SettingRef => ({ entityType: "app_config", entityId: key });

/** Calls a save function of the database, which also files the old value in the audit log. */
export async function saveVersioned<T = void>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error?.message === "changed_elsewhere") throw new ChangedElsewhere();
  if (error) throw error;
  return data;
}

/** One setting the product reads for every customer. */
export function useAppConfig<T>(key: ConfigKey) {
  return useQuery({
    queryKey: keys.appConfig.detail(key),
    queryFn: async (): Promise<{ value: T; version: string }> => {
      const { data, error } = await db.from("app_config").select("value, updated_at").eq("key", key).single();
      if (error) throw error;
      return { value: data.value, version: data.updated_at };
    },
  });
}

export function useSaveAppConfig<T>(key: ConfigKey, successMessage: string, onSaved: () => void) {
  const queryClient = useQueryClient();
  return useAdminMutation<{ value: T; base: string }>(
    async ({ value, base }) => {
      await saveVersioned("save_app_config_admin", { p_key: key, p_value: value, p_version: base });
      // Wait for the new value, so the form never flashes the old one.
      await queryClient.invalidateQueries({ queryKey: keys.appConfig.detail(key) });
    },
    { invalidate: [keys.audit.all], successMessage, onSuccess: onSaved },
  );
}
