import { describe, expect, it } from "vitest";
import { cleanSearch, planName, planState, type UserPlan } from "./status";

const now = new Date("2026-12-22T00:00:00Z");
const plan = (over: Partial<UserPlan>): UserPlan => ({
  status: "active", stripe_subscription_id: "sub_1", current_period_end: "2027-01-10T00:00:00Z", trial_end: null, plans: { display_name: "Pro" }, ...over,
});

describe("planState", () => {
  it("needs a Stripe subscription and a running period to be paid", () => {
    expect(planState(plan({}), now)).toBe("paid");
    expect(planState(plan({ stripe_subscription_id: null }), now)).toBe("unconfirmed");
    expect(planState(plan({ current_period_end: null }), now)).toBe("unconfirmed");
    expect(planState(plan({ current_period_end: "2026-12-01T00:00:00Z" }), now)).toBe("unconfirmed");
  });

  it("separates running and finished trials", () => {
    expect(planState(plan({ status: "trialing", trial_end: "2026-12-25T00:00:00Z" }), now)).toBe("trial");
    expect(planState(plan({ status: "trialing", trial_end: "2026-12-20T00:00:00Z" }), now)).toBe("ended");
    expect(planState(plan({ status: "trialing" }), now)).toBe("ended");
  });

  it("handles accounts without a plan", () => {
    expect(planState(null, now)).toBe("none");
    expect(planName(null)).toBe("–");
    expect(planName(plan({}))).toBe("eBay Pro");
  });
});

describe("cleanSearch", () => {
  it("drops characters that would change the filter", () => {
    expect(cleanSearch('a,b(c)"d%*\\')).toBe("a b c d");
    expect(cleanSearch(" john.doe@mail.com ")).toBe("john.doe@mail.com");
  });
});
