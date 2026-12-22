import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@repo/api-client/supabase/client";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/ui/select";
import { useAdminMutation } from "@/core/data/mutate";
import { keys } from "@/core/data/keys";
import { invokeFn, logAdminAction } from "@/core/data/resource";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { recordChange, useStoredSetting, writeSetting, type SettingRef } from "@/core/settings/store";
import { useDraft } from "@/core/settings/useDraft";
import { useWriterReach } from "@/modules/listing-rules/useListingRules";
import { keyProblem, MODELS } from "./ai";

const MODEL_KEY = "ext_ai_model";
const SECRET_KEY = "ext_ai_api_key";
const MODEL_REF: SettingRef = { entityType: "admin_settings", entityId: MODEL_KEY };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- table missing from the generated types
const db = supabase as any;

/** Only whether a key is saved and since when; the key itself never leaves the database. */
const useSecretState = () =>
  useQuery({
    queryKey: keys.settings.detail(SECRET_KEY),
    queryFn: async (): Promise<string> => {
      const { data, error } = await db.from("admin_settings").select("updated_at").eq("key", SECRET_KEY).neq("value", "").maybeSingle();
      if (error) throw error;
      return data?.updated_at ?? "";
    },
  });

export default function AiPage() {
  const queryClient = useQueryClient();
  const model = useStoredSetting(MODEL_KEY);
  const secret = useSecretState();
  const saved = model.data?.value ?? "";
  const draft = useDraft(saved, model.data?.version ?? "");
  const [key, setKey] = useState("");
  const newKey = key.trim();
  const problem = keyProblem(key);
  const reach = useWriterReach();
  const options = MODELS.some((m) => m.value === draft.value) || !draft.value ? MODELS : [...MODELS, { value: draft.value, label: draft.value, hint: "In use now" }];

  const test = useAdminMutation(
    async () => {
      const r = await invokeFn<{ success?: boolean }>("test-api-key", { provider: "openai", apiKey: newKey, model: draft.value });
      if (!r.success) throw new Error("OpenAI did not accept this key");
    },
    { successMessage: "The key works" },
  );

  const save = useAdminMutation(
    async () => {
      if (draft.dirty) {
        await writeSetting(MODEL_KEY, draft.value, draft.base);
        await recordChange(MODEL_REF, "ai_model_updated", saved, draft.value);
        // Wait for the new value, so the form never flashes the old one.
        await queryClient.invalidateQueries({ queryKey: keys.settings.detail(MODEL_KEY) });
        draft.discard();
      }
      if (newKey) {
        const { data, error } = await db.from("admin_settings").upsert({ key: SECRET_KEY, value: newKey, updated_at: new Date().toISOString() }, { onConflict: "key" }).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("The key could not be saved");
        setKey("");
        // The key is never written to the log.
        await logAdminAction({ action: "ai_key_replaced", entityType: "admin_settings", entityId: SECRET_KEY });
      }
    },
    { invalidate: [keys.settings.all, keys.audit.all], successMessage: "AI settings saved" },
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="The AI that writes titles and descriptions" actions={model.data && <EarlierVersions<string> of={MODEL_REF} onPick={draft.set} />} />
      <section className={cardClass}>
        <StateLayout isLoading={model.isLoading || secret.isLoading} isError={model.isError || secret.isError} onRetry={() => { void model.refetch(); void secret.refetch(); }}>
          <SettingRow htmlFor="ai-model" label="Model" hint="Which OpenAI model writes the texts">
            <Select value={draft.value} onValueChange={draft.set}>
              <SelectTrigger id="ai-model" className="h-9 text-[13px]"><SelectValue placeholder="Choose a model" /></SelectTrigger>
              <SelectContent>
                {options.map((m) => <SelectItem key={m.value} value={m.value}>{m.label} <span className="text-muted-foreground">· {m.hint}</span></SelectItem>)}
              </SelectContent>
            </Select>
          </SettingRow>
          <SettingRow htmlFor="ai-key" label="OpenAI key" hint={secret.data ? "A key is saved. It is never shown again; a new one replaces it." : "No key saved. Titles and descriptions do not work without one."}>
            <div className="flex gap-2">
              <Input id="ai-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={secret.data ? "Paste a new key to replace it" : "Paste the key"} className="h-9 text-[13px]" />
              <Button variant="outline" size="sm" className="h-9 shrink-0 text-[13px]" disabled={!newKey || !!problem || test.isPending} onClick={() => test.mutate()}>
                {test.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Test key
              </Button>
            </div>
          </SettingRow>
        </StateLayout>
      </section>
      <SaveBar dirty={draft.dirty || !!newKey} saving={save.isPending} problem={problem} note={reach} onDiscard={() => { draft.discard(); setKey(""); }} onSave={() => save.mutate()} />
    </div>
  );
}
