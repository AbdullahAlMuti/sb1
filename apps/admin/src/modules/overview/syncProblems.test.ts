import { describe, expect, it } from "vitest";
import { groupSyncErrors, isFailing, syncAlerts, syncReason, type SyncState } from "./syncProblems";

const who = { email: "a@example.com", full_name: null };
const row = (user_id: string, created_at: string, error?: string, profiles: typeof who | null = who) => ({
  user_id, created_at, metadata: error ? { error } : null, profiles,
});

it("groups sync errors per customer, keeps the newest, and counts a double log once", () => {
  const rows = [
    row("1", "2026-12-22T10:00:01Z", "ebay_session_required"),
    row("1", "2026-12-22T10:00:00Z", "other"),
    row("2", "2026-12-21T10:00:00Z", undefined, null),
    row("1", "2026-12-20T10:00:00Z"),
  ];
  expect(groupSyncErrors(rows)).toEqual([
    { userId: "1", name: "a@example.com", count: 2, last: "2026-12-22T10:00:01Z", reason: "Signed out of eBay" },
    { userId: "2", name: "Unknown customer", count: 1, last: "2026-12-21T10:00:00Z", reason: "Unknown reason" },
  ]);
});

it("names the reason from the log", () => {
  expect(syncReason({ reason: "User not authenticated" })).toBe("Signed out of SellerSuit");
  expect(syncReason({ error: "csv_download_failed" })).toBe("eBay did not return the orders");
});

it("is failing only when nothing has synced since", () => {
  const [p] = groupSyncErrors([row("1", "2026-12-22T10:00:00Z")]);
  expect(isFailing(p, "2026-12-22T09:00:00Z")).toBe(true);
  expect(isFailing(p, "2026-12-22T11:00:00Z")).toBe(false);
  expect(isFailing(p, null)).toBe(true);
  expect(isFailing(undefined, null)).toBe(false);
});

describe("syncAlerts", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const state = (over: Partial<SyncState>): SyncState => ({ user_id: "1", is_sync_enabled: true, schedule_mode: "interval", schedule_saved_at: "2026-12-01T00:00:00Z", last_success_at: "2026-12-22T06:00:00Z", profiles: who, ...over });

  it("reports a failure until a sync works again", () => {
    const errors = [row("1", "2026-12-22T10:00:00Z", "csv_download")];
    expect(syncAlerts(errors, [], [], now)).toMatchObject([{ userId: "1", title: "eBay sync is failing", end: "1 in 7 days" }]);
    expect(syncAlerts(errors, [], [state({ last_success_at: "2026-12-22T11:00:00Z" })], now)).toEqual([]);
    expect(syncAlerts(errors, [{ user_id: "1", created_at: "2026-12-22T11:00:00Z" }], [], now)).toEqual([]);
  });
  it("reports an automatic sync that went quiet, once", () => {
    const quiet = state({ last_success_at: "2026-12-18T06:00:00Z" });
    expect(syncAlerts([], [], [quiet], now)).toMatchObject([{ userId: "1", title: "eBay sync has stopped", end: "4 days" }]);
    expect(syncAlerts([row("1", "2026-12-22T10:00:00Z")], [], [quiet], now)).toHaveLength(1);
  });
  it("leaves customers alone who sync by hand, just switched it on, or synced lately", () => {
    const old = "2026-12-01T00:00:00Z";
    for (const s of [state({}), state({ schedule_mode: null, last_success_at: old }), state({ is_sync_enabled: false, last_success_at: old }), state({ schedule_saved_at: "2026-12-21T00:00:00Z", last_success_at: null })]) {
      expect(syncAlerts([], [], [s], now)).toEqual([]);
    }
  });
});
