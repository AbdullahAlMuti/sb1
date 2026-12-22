export interface Device {
  id: string;
  userId: string;
  userEmail: string;
  deviceName: string | null;
  browser: string | null;
  extensionVersion: string | null;
  status: string;
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
}

/** Matches the email, version, browser or device id. */
export function filterDevices(devices: Device[], status: string, search: string): Device[] {
  const q = search.trim().toLowerCase();
  return devices.filter(
    (d) =>
      (status === "all" || d.status === status) &&
      (!q || [d.userEmail, d.extensionVersion, d.browser, d.deviceName, d.id].some((v) => v?.toLowerCase().includes(q))),
  );
}

export interface ConnectSwitch {
  key: string;
  label: string;
  hint: string;
  /** What customers notice when it goes off. */
  off: string;
}

/** The extension switches the server or the extension really checks. */
export const CONNECT_SWITCHES: ConnectSwitch[] = [
  { key: "extension_new_auth_enabled", label: "Extension connection", hint: "The main switch. Every connected device depends on it.", off: "Every connected extension stops working until this is on again." },
  { key: "extension_pairing_fallback_enabled", label: "Connect with a code", hint: "Customers type a 6-digit code on the website", off: "Customers can no longer connect a new device with a code." },
  { key: "extension_auto_connect_enabled", label: "Connect without a code", hint: "The extension opens the website and the customer approves it there", off: "Customers need a code to connect a new device." },
  { key: "extension_legacy_fallback_enabled", label: "Old sign-in", hint: "Lets older extension versions use the website sign-in", off: "Customers on older extension versions are signed out and have to connect again." },
];
