import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@repo/api-client/supabase/client";
import { useAdminMutation } from "@/core/data/mutate";
import { keys } from "@/core/data/keys";
import { ChangedElsewhere } from "@/core/settings/draft";
import { recordChange, writeSetting, type SettingRef } from "@/core/settings/store";
import { planValue } from "@/modules/billing/featureDraft";
import { useFeatureTable } from "@/modules/billing/useFeatures";
import { inOrder, type Layout, type WordRules } from "./rules";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- table missing from the generated types
const db = supabase as any;

export const TITLE_KEY = "ext_title_prompt";
export const TITLE_REF: SettingRef = { entityType: "admin_settings", entityId: TITLE_KEY };
export const LAYOUT_REF: SettingRef = { entityType: "description_config", entityId: "layout" };
export const WORDS_REF: SettingRef = { entityType: "description_config", entityId: "words" };

interface DescriptionRow extends Layout {
  version: number;
  exclusion_rules: WordRules;
}

/** The single row every AI description is written from. */
export function useDescriptionRules() {
  return useQuery({
    queryKey: keys.descriptionRules.all,
    queryFn: async (): Promise<DescriptionRow | null> => {
      const { data, error } = await db
        .from("description_config")
        .select("version, sections, exclusion_rules, prompt_skeleton, output_format")
        .eq("scope", "global")
        .maybeSingle();
      if (error) throw error;
      return data && { ...data, sections: inOrder(data.sections ?? []), exclusion_rules: data.exclusion_rules ?? {} };
    },
  });
}

type Patch = Partial<Omit<DescriptionRow, "version">>;

interface SaveRules<T> {
  value: T;
  old: T;
  base: string;
}

/** Saves one part of the row; `toPatch` says which columns the value fills. */
export function useSaveDescriptionRules<T>(ref: SettingRef, toPatch: (value: T) => Patch, onSaved: () => void) {
  const queryClient = useQueryClient();
  return useAdminMutation<SaveRules<T>>(
    async ({ value, old, base }) => {
      const version = Number(base);
      const { data, error } = await db
        .from("description_config")
        .update({ ...toPatch(value), version: version + 1, updated_at: new Date().toISOString() })
        .eq("scope", "global")
        .eq("version", version)
        .select("version");
      if (error) throw error;
      if (!data?.length) throw new ChangedElsewhere();
      await recordChange(ref, `description_${ref.entityId}_updated`, old, value);
      // Wait for the new value, so the form never flashes the old one.
      await queryClient.invalidateQueries({ queryKey: keys.descriptionRules.all });
    },
    { invalidate: [keys.audit.all], successMessage: "Saved. New descriptions follow it.", onSuccess: onSaved },
  );
}

export function useSaveTitleRules(onSaved: () => void) {
  const queryClient = useQueryClient();
  return useAdminMutation<SaveRules<string>>(
    async ({ value, old, base }) => {
      await writeSetting(TITLE_KEY, value, base);
      await recordChange(TITLE_REF, "title_instructions_updated", old, value);
      await queryClient.invalidateQueries({ queryKey: keys.settings.detail(TITLE_KEY) });
    },
    { invalidate: [keys.audit.all], successMessage: "Saved. New titles follow it.", onSuccess: onSaved },
  );
}

/** Who a change to the AI's texts reaches. */
export function useWriterReach(): string | undefined {
  const { data } = useFeatureTable();
  if (!data) return undefined;
  if (data.paused.has("ai_writer")) return "AI titles and descriptions are paused, so nobody sees this yet.";
  const n = data.plans.filter((p) => planValue(p, "ai_writer") === true).reduce((sum, p) => sum + p.accounts, 0);
  return `Reaches ${n.toLocaleString("en-US")} ${n === 1 ? "account" : "accounts"} on plans with AI titles and descriptions. Published listings stay as they are.`;
}
