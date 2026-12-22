import { useQuery } from "@tanstack/react-query";
import { useAdminMutation } from "@/core/data/mutate";
import { keys } from "@/core/data/keys";
import { invokeFn, list } from "@/core/data/resource";
import { CONNECT_SWITCHES, type Device } from "./devices";

/** The most the server returns at once. */
export const DEVICE_LIMIT = 100;

export function useDevices() {
  return useQuery({
    queryKey: keys.extensionDevices.list(),
    queryFn: async () => {
      const r = await invokeFn<{ data: Device[]; pagination: { total: number } }>("extension-admin-devices", { page: 1, pageSize: DEVICE_LIMIT });
      return { devices: r.data, total: r.pagination.total };
    },
  });
}

export interface DeviceDetail {
  sessions: { id: string; status: string; created_at: string; last_seen_at: string | null }[];
  activityLogs: { id: string; event_type: string; created_at: string }[];
}

export function useDevice(id: string | null) {
  return useQuery({
    queryKey: keys.extensionDevices.detail(id ?? ""),
    enabled: !!id,
    queryFn: async () => (await invokeFn<{ data: DeviceDetail }>("extension-admin-device-detail", { deviceId: id })).data,
  });
}

export function useDisconnectDevice() {
  return useAdminMutation<{ id: string; reason: string }>(
    ({ id, reason }) => invokeFn("extension-device-revoke", { deviceId: id, reason }),
    { invalidate: [keys.extensionDevices.all, keys.audit.all], successMessage: "Device disconnected" },
  );
}

export function useConnectSwitches() {
  return useQuery({
    queryKey: keys.featureFlags.list({ of: "extension" }),
    queryFn: async () => {
      const { rows } = await list<{ key: string; enabled: boolean; rollout_percentage: number | null }>("app_feature_flags", { select: "key, enabled, rollout_percentage" });
      // The server treats a switch at 0% as off.
      const on = new Set(rows.filter((r) => r.enabled && (r.rollout_percentage ?? 0) > 0).map((r) => r.key));
      return Object.fromEntries(CONNECT_SWITCHES.map((s) => [s.key, on.has(s.key)])) as Record<string, boolean>;
    },
  });
}

export function useSetConnectSwitch() {
  return useAdminMutation<{ key: string; enabled: boolean }>(
    (v) => invokeFn("extension-admin-update-feature-flag", v),
    { invalidate: [keys.featureFlags.all, keys.audit.all], successMessage: (_, v) => (v.enabled ? "Turned on" : "Turned off") },
  );
}
