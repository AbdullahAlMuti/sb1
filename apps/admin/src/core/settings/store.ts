import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@repo/api-client/supabase/client";
import { keys } from "@/core/data/keys";
import { list, logAdminAction } from "@/core/data/resource";
import { ChangedElsewhere, readOld } from "./draft";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- admin tables missing from the generated types
const db = supabase as any;

/** Where a setting's changes are filed in the audit log. */
export interface SettingRef {
  entityType: "admin_settings" | "description_config" | "app_config" | "listing_templates";
  entityId: string;
}

/** Files a change with its old value, so it can be brought back. */
export async function recordChange(ref: SettingRef, action: string, oldValue: unknown, newValue: unknown) {
  if (!(await logAdminAction({ action, ...ref, oldValue, newValue }))) {
    toast.warning("Saved, but the earlier version could not be kept.");
  }
}

export interface StoredSetting {
  value: string;
  /** Empty while the setting has never been saved. */
  version: string;
}

/** One row of `admin_settings`. Never use it for a key that must stay secret. */
export function useStoredSetting(key: string) {
  return useQuery({
    queryKey: keys.settings.detail(key),
    queryFn: async (): Promise<StoredSetting> => {
      const { data, error } = await db.from("admin_settings").select("value, updated_at").eq("key", key).maybeSingle();
      if (error) throw error;
      return { value: data?.value ?? "", version: data?.updated_at ?? "" };
    },
  });
}

/** Saves one setting if nobody changed it since `version`. */
export async function writeSetting(key: string, value: string, version: string) {
  if (!version) {
    const { error } = await db.from("admin_settings").insert({ key, value });
    if (error) throw error;
    return;
  }
  const { data, error } = await db.from("admin_settings").update({ value, updated_at: new Date().toISOString() }).eq("key", key).eq("updated_at", version).select("key");
  if (error) throw error;
  if (!data?.length) throw new ChangedElsewhere();
}

export interface EarlierVersion<T> {
  id: string;
  value: T;
  replacedAt: string;
}

/** Values this setting had before, newest first. */
export function useEarlierVersions<T>({ entityType, entityId }: SettingRef) {
  return useQuery({
    queryKey: keys.audit.list({ entityType, entityId }),
    queryFn: async (): Promise<EarlierVersion<T>[]> => {
      const { rows } = await list<{ id: string; old_value: string | null; created_at: string }>("admin_audit_logs", {
        select: "id, old_value, created_at",
        filters: { entity_type: entityType, entity_id: entityId },
        order: { column: "created_at", ascending: false },
        page: 1,
        pageSize: 20,
      });
      return rows.flatMap((r) => {
        const value = readOld<T>(r.old_value);
        return value === null ? [] : [{ id: r.id, value, replacedAt: r.created_at }];
      });
    },
    placeholderData: keepPreviousData,
  });
}
