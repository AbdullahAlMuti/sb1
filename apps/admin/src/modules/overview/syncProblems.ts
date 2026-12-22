export interface SyncError {
  user_id: string;
  created_at: string;
  metadata: { error?: string; reason?: string } | null;
  profiles: { email: string | null; full_name: string | null } | null;
}

export interface SyncProblem {
  userId: string;
  name: string;
  count: number;
  last: string;
  reason: string;
}

const REASONS: [RegExp, string][] = [
  [/ebay_session|ebay.*(login|sign)/i, "Signed out of eBay"],
  [/not authenticated|unauthorized/i, "Signed out of SellerSuit"],
  [/csv|download/i, "eBay did not return the orders"],
];

/** Why the last sync failed, in words a customer would understand. */
export function syncReason(metadata: SyncError["metadata"]) {
  const text = metadata?.error ?? metadata?.reason ?? "";
  return REASONS.find(([re]) => re.test(text))?.[1] ?? "Unknown reason";
}

/** Newest first, one entry per customer. The extension logs one failure twice within a moment; it counts once. */
export function groupSyncErrors(rows: SyncError[]): SyncProblem[] {
  const byUser = new Map<string, SyncProblem & { at: number }>();
  for (const r of rows) {
    const at = Date.parse(r.created_at);
    const seen = byUser.get(r.user_id);
    if (!seen) {
      const name = r.profiles?.full_name || r.profiles?.email || "Unknown customer";
      byUser.set(r.user_id, { userId: r.user_id, name, count: 1, last: r.created_at, reason: syncReason(r.metadata), at });
    } else {
      if (seen.at - at > 5000) seen.count++;
      seen.at = at;
    }
  }
  return [...byUser.values()].map(({ at: _at, ...problem }) => problem);
}

/** A failure only matters when no sync has worked since. */
export const isFailing = (problem: SyncProblem | undefined, lastSync: string | null) =>
  !!problem && (!lastSync || Date.parse(problem.last) > Date.parse(lastSync));
