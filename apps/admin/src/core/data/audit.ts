import { supabase } from "@repo/api-client/supabase/client";

export interface AuditEntry {
  id: string;
  action: string;
  reason: string | null;
  customerId: string | null;
  createdAt: string;
}

interface AuditQuery {
  userId?: string;
  search?: string;
  page: number;
  pageSize: number;
}

/** Newest first across both tables, cut to one page. */
export function mergeAudit(a: AuditEntry[], b: AuditEntry[], page: number, pageSize: number) {
  return [...a, ...b].sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt)).slice((page - 1) * pageSize, page * pageSize);
}

/**
 * Admin actions live in two tables: the user functions (credits, plan, suspend)
 * write `audit_logs`, page edits write `admin_audit_logs`. Entries the system
 * writes by itself (price checks, extension sign-ins, order views) are left out.
 */
export async function fetchAudit({ userId, search, page, pageSize }: AuditQuery) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tables missing from the generated types
  const db = supabase as any;
  let users = db.from("audit_logs").select("id, action, user_id, entity_type, entity_id, metadata, created_at", { count: "exact" }).not("action", "like", "EXTENSION_%").neq("action", "list_orders_with_pii");
  let edits = db.from("admin_audit_logs").select("id, action, reason, target_user_id, created_at", { count: "exact" }).neq("action", "pricing_drift");
  if (userId) {
    users = users.or(`user_id.eq.${userId},entity_id.eq.${userId}`);
    edits = edits.eq("target_user_id", userId);
  }
  if (search) {
    users = users.ilike("action", `%${search}%`);
    edits = edits.ilike("action", `%${search}%`);
  }
  const newest = (q: typeof users) => q.order("created_at", { ascending: false }).limit(page * pageSize);
  const [u, e] = await Promise.all([newest(users), newest(edits)]);
  if (u.error || e.error) throw u.error ?? e.error;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fromUsers: AuditEntry[] = u.data.map((r: any) => ({
    id: r.id,
    action: r.action,
    reason: r.metadata?.reason ?? null,
    // Deleted accounts have no page to open.
    customerId: r.action === "USER_DELETED" ? null : r.metadata?.admin_id ? r.user_id : r.entity_type === "user" ? r.entity_id : null,
    createdAt: r.created_at,
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fromEdits: AuditEntry[] = e.data.map((r: any) => ({ id: r.id, action: r.action, reason: r.reason, customerId: r.action === "customer_deleted" ? null : r.target_user_id, createdAt: r.created_at }));
  return { rows: mergeAudit(fromUsers, fromEdits, page, pageSize), total: (u.count ?? 0) + (e.count ?? 0) };
}
