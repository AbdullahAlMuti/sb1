export interface PlanOption { id: string; display_name: string }
interface Target { target_audience: string | null; target_plan_id: string | null }

/** Who a notice is for. The database (notice_is_for_me) applies the same words. */
export const audienceOptions = (plans: PlanOption[]) => [
  { value: "all", label: "Everyone" },
  { value: "paid", label: "Customers with a paid plan" },
  { value: "trial", label: "Customers on a trial" },
  { value: "free", label: "Customers without a plan" },
  ...plans.map((p) => ({ value: `plan:${p.id}`, label: `Only ${p.display_name}` })),
  { value: "admin", label: "Only admins" },
];

export const audienceOf = (n: Target) => (n.target_audience === "plan" ? `plan:${n.target_plan_id}` : n.target_audience ?? "all");

export const audienceRecord = (value: string): Target =>
  value.startsWith("plan:") ? { target_audience: "plan", target_plan_id: value.slice(5) } : { target_audience: value, target_plan_id: null };
