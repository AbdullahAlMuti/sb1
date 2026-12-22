import { useState } from "react";
import { Switch } from "@repo/ui/components/ui/switch";
import { cardClass } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { SettingRow } from "@/core/settings/SettingRow";
import { CONNECT_SWITCHES, type ConnectSwitch } from "./devices";
import { useConnectSwitches, useSetConnectSwitch } from "./useExtension";

/** How the extension may connect. Each switch acts at once, so each one asks first. */
export default function ConnectingPage() {
  const { data, isLoading, isError, refetch } = useConnectSwitches();
  const [changing, setChanging] = useState<{ item: ConnectSwitch; enabled: boolean } | null>(null);
  const change = useSetConnectSwitch();

  return (
    <div className="space-y-4">
      <PageHeader title="Extension" description="Where customers use the extension, and how they connect it" />
      <section className={cardClass}>
        <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}>
          {CONNECT_SWITCHES.map((item) => (
            <SettingRow key={item.key} label={item.label} hint={item.hint}>
              <Switch checked={!!data?.[item.key]} aria-label={item.label} onCheckedChange={(enabled) => setChanging({ item, enabled })} />
            </SettingRow>
          ))}
        </StateLayout>
      </section>
      <ConfirmDialog
        open={!!changing}
        onOpenChange={(o) => !o && setChanging(null)}
        title={changing ? `Turn ${changing.enabled ? "on" : "off"} “${changing.item.label}”?` : ""}
        description={changing?.enabled ? changing.item.hint : changing?.item.off}
        impact="Applies to every customer at once."
        destructive={!changing?.enabled}
        confirmLabel={changing?.enabled ? "Turn on" : "Turn off"}
        onConfirm={async () => { if (changing) await change.mutateAsync({ key: changing.item.key, enabled: changing.enabled }); }}
      />
    </div>
  );
}
