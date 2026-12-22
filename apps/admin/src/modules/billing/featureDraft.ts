import { FEATURES, planHas, planLimit, type PlanRules } from "@repo/config/features";

export interface PlanColumn extends PlanRules {
  id: string;
  display_name: string;
  accounts: number;
}
/** Edits not saved yet: plan id -> feature key -> new value. */
export type Draft = Record<string, Record<string, boolean | number>>;

export const planValue = (plan: PlanRules, key: string): boolean | number => {
  const f = FEATURES.find((x) => x.key === key)!;
  return f.kind === "limit" ? planLimit(plan, f) : planHas(plan, f);
};

/** The draft with one cell changed; a cell set back to its saved value leaves the draft. */
export function editDraft(draft: Draft, plan: PlanColumn, key: string, value: boolean | number): Draft {
  const { [key]: _, ...rest } = draft[plan.id] ?? {};
  const cells = value === planValue(plan, key) ? rest : { ...rest, [key]: value };
  const { [plan.id]: __, ...others } = draft;
  return Object.keys(cells).length ? { ...others, [plan.id]: cells } : others;
}

const show = (v: boolean | number) => (v === true ? "on" : v === false ? "off" : v === -1 ? "unlimited" : v.toLocaleString("en-US"));

/** The draft in words, for the last check before saving. */
export function describeDraft(draft: Draft, plans: PlanColumn[]) {
  return plans.filter((p) => draft[p.id]).map((p) => ({
    id: p.id,
    plan: p.display_name,
    accounts: p.accounts,
    lines: FEATURES.filter((f) => f.key in draft[p.id]).map((f) => `${f.label}: ${show(planValue(p, f.key))} → ${show(draft[p.id][f.key])}`),
  }));
}
