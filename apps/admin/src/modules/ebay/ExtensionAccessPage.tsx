import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import { cardClass } from "@/core/ui/Card";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { configRef, useAppConfig, useSaveAppConfig } from "@/core/settings/appConfig";
import { EarlierVersions } from "@/core/settings/EarlierVersions";
import { SaveBar } from "@/core/settings/SaveBar";
import { SettingRow } from "@/core/settings/SettingRow";
import { useDraft } from "@/core/settings/useDraft";
import { useDevices } from "@/modules/extension/useExtension";
import { olderDevices, SUPPLIERS, versionProblem, type ExtensionAccess } from "./controls";

const EMPTY: ExtensionAccess = { minimumVersion: "", pausedSuppliers: [] };

/** Who may list with the extension: the oldest version, and the suppliers that are on. */
export default function ExtensionAccessPage() {
  const { data, isLoading, isError, refetch } = useAppConfig<ExtensionAccess>("extension");
  const saved = data?.value ?? EMPTY;
  const draft = useDraft(saved, data?.version ?? "");
  const save = useSaveAppConfig<ExtensionAccess>("extension", "Saved. Extensions follow it within about 10 minutes.", draft.discard);
  const devices = useDevices().data?.devices;
  const { minimumVersion, pausedSuppliers } = draft.value;
  const problem = versionProblem(minimumVersion);
  const older = devices && !problem ? olderDevices(devices, minimumVersion.trim()) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader title="Extension" description="Where customers use the extension, and how they connect it" actions={data && <EarlierVersions<ExtensionAccess> of={configRef("extension")} onPick={draft.set} />} />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}>
          <SettingRow label="Oldest version allowed" hint="Older versions can't list until the customer updates" htmlFor="minimum-version">
            <Input id="minimum-version" value={minimumVersion} onChange={(e) => draft.set({ ...draft.value, minimumVersion: e.target.value })} className="h-9 w-28 text-[13px] tabular-nums" />
          </SettingRow>
          {SUPPLIERS.map(({ key, label }) => (
            <SettingRow key={key} label={`List from ${label}`} hint="Off stops new listings from it. Published listings stay.">
              <Switch
                checked={!pausedSuppliers.includes(key)}
                aria-label={`List from ${label}`}
                onCheckedChange={(on) => draft.set({ ...draft.value, pausedSuppliers: SUPPLIERS.map((s) => s.key).filter((k) => (k === key ? !on : pausedSuppliers.includes(k))) })}
              />
            </SettingRow>
          ))}
        </StateLayout>
      </section>
      <p className="px-1 text-xs text-muted-foreground">Works in extension versions released after 1.5.0. Earlier ones ignore these settings.</p>
      <SaveBar
        dirty={draft.dirty}
        saving={save.isPending}
        problem={problem}
        note={older != null && (older ? `${older} of the newest connected ${older === 1 ? "devices has" : "devices have"} to update first` : "No connected device is on an older version")}
        onDiscard={draft.discard}
        onSave={() => save.mutate({ value: { ...draft.value, minimumVersion: minimumVersion.trim() }, base: draft.base })}
      />
    </div>
  );
}
