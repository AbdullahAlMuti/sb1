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

export interface SyncState {
  user_id: string;
  is_sync_enabled: boolean | null;
  schedule_mode: string | null;
  schedule_saved_at: string | null;
  last_success_at: string | null;
  profiles: SyncError["profiles"];
}

export interface SyncAlert {
  userId: string;
  title: string;
  sub: string;
  end: string;
}

/** The browser must be open to sync, so a quiet day or two is normal. */
const QUIET_DAYS = 3;
const days = (ms: number) => Math.floor(ms / 86_400_000);
const latest = (...times: (string | null | undefined)[]) => times.reduce<string | null>((a, b) => (b && (!a || Date.parse(b) > Date.parse(a)) ? b : a), null);

/** One line per customer whose sync fails, or runs by itself and went quiet. Gone as soon as a sync works. */
export function syncAlerts(errors: SyncError[], worked: { user_id: string; created_at: string }[], states: SyncState[], now: number): SyncAlert[] {
  const lastSync = (userId: string) =>
    latest(states.find((s) => s.user_id === userId)?.last_success_at, ...worked.filter((w) => w.user_id === userId).map((w) => w.created_at));
  const failing = groupSyncErrors(errors).filter((p) => isFailing(p, lastSync(p.userId)));
  const quiet = states.flatMap((s) => {
    const automatic = s.is_sync_enabled !== false && (s.schedule_mode === "interval" || s.schedule_mode === "times");
    const since = latest(lastSync(s.user_id), s.schedule_saved_at);
    if (!automatic || !since || days(now - Date.parse(since)) < QUIET_DAYS || failing.some((p) => p.userId === s.user_id)) return [];
    return [{ userId: s.user_id, name: s.profiles?.full_name || s.profiles?.email || "Unknown customer", days: days(now - Date.parse(since)) }];
  });
  return [
    ...failing.map((p) => ({ userId: p.userId, title: "eBay sync is failing", sub: `${p.name} · ${p.reason}`, end: `${p.count} in 7 days` })),
    ...quiet.map((q) => ({ userId: q.userId, title: "eBay sync has stopped", sub: `${q.name} · Automatic sync is on, but nothing came in`, end: `${q.days} days` })),
  ];
}
