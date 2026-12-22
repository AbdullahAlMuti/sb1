import { addDays } from "date-fns";

export interface FeatureRow {
  feature_key: string;
  allowed: boolean;
  source: "admin" | "suspended" | "paused" | "customer" | "no_plan" | "plan";
  expires_at: string | null;
  reason: string | null;
}

/** Why the customer can or can't use a feature. */
export function why(row: FeatureRow, day: (iso: string) => string): string {
  switch (row.source) {
    case "admin": return "Admins can use everything";
    case "suspended": return "The account is suspended";
    case "paused": return "Paused for everyone";
    case "no_plan": return "No active plan";
    case "plan": return row.allowed ? "In their plan" : "Not in their plan";
    case "customer": return `${row.allowed ? "Given" : "Blocked"} by an admin${row.expires_at ? ` until ${day(row.expires_at)}` : ""}`;
  }
}

/** The chosen end as a date; null means it has no end. */
export function endDate(values: Record<string, unknown>, now = new Date()): string | null {
  const days = Number(values.days) || 0;
  return values.access === "plan" || days === 0 ? null : addDays(now, days).toISOString();
}
