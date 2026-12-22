import { expect, it } from "vitest";
import { groupSyncErrors, isFailing, syncReason } from "./syncProblems";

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
