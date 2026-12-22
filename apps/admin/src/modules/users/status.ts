import { type Tone } from "@/core/ui/StatusBadge";

export interface UserPlan {
  status: string;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  trial_end: string | null;
  plans: { display_name: string } | null;
}

export type PlanState = "paid" | "trial" | "ended" | "unconfirmed" | "none";

export const STATE_LABEL: Record<PlanState, { text: string; tone: Tone }> = {
  paid: { text: "Active", tone: "green" },
  trial: { text: "Trial", tone: "blue" },
  ended: { text: "Trial ended", tone: "amber" },
  unconfirmed: { text: "Payment not confirmed", tone: "amber" },
  none: { text: "No plan", tone: "gray" },
};

const isFuture = (value: string | null, now: Date) => !!value && new Date(value) > now;

/**
 * A plan counts as paid only with a Stripe subscription and a period that is
 * still running. `applyState` in useUsers is the same rule as a server filter.
 */
export function planState(plan: UserPlan | null, now = new Date()): PlanState {
  if (!plan) return "none";
  if (plan.status === "trialing") return isFuture(plan.trial_end, now) ? "trial" : "ended";
  return plan.stripe_subscription_id && isFuture(plan.current_period_end, now) ? "paid" : "unconfirmed";
}

/** The marketplace is part of the plan name, so eBay and Shopify plans never mix. */
export const planName = (plan: UserPlan | null) => (plan?.plans ? `eBay ${plan.plans.display_name}` : "–");

/** Only letters, numbers and the signs found in names and emails reach the filter. */
export const cleanSearch = (q: string) => q.replace(/[,()"\\%*]/g, " ").replace(/\s+/g, " ").trim();
