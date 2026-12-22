import { expect, it } from "vitest";
import { endDate, why, type FeatureRow } from "./featureAccess";

const row = (r: Partial<FeatureRow>): FeatureRow => ({ feature_key: "bulk_lister", allowed: true, source: "plan", expires_at: null, reason: null, ...r });
const now = new Date("2026-12-22T10:00:00Z");

it("says why a feature is on or off", () => {
  expect(why(row({}), String)).toBe("In their plan");
  expect(why(row({ allowed: false }), String)).toBe("Not in their plan");
  expect(why(row({ source: "customer", expires_at: "Dec 29" }), String)).toBe("Given by an admin until Dec 29");
  expect(why(row({ source: "customer", allowed: false }), String)).toBe("Blocked by an admin");
});

it("turns the chosen days into an end date", () => {
  expect(endDate({ access: "on", days: "7" }, now)).toBe("2026-12-29T10:00:00.000Z");
  expect(endDate({ access: "on", days: "0" }, now)).toBeNull();
  expect(endDate({ access: "plan", days: "7" }, now)).toBeNull();
});
