import { describe, expect, it } from "vitest";
import { describeDraft, editDraft, type PlanColumn } from "./featureDraft";

const starter: PlanColumn = {
  id: "s", display_name: "Starter", accounts: 13, max_listings: 500, max_auto_orders: -1,
  feature_flags: { bulk_lister: true, profitable_products: false },
};

describe("editing the features table", () => {
  it("collects changes per plan and says them in words", () => {
    let draft = editDraft({}, starter, "profitable_products", true);
    draft = editDraft(draft, starter, "max_listings", -1);
    draft = editDraft(draft, starter, "max_auto_orders", 1000);
    expect(describeDraft(draft, [starter])).toEqual([{
      id: "s", plan: "Starter", accounts: 13,
      lines: ["Active listings: 500 → unlimited", "Auto orders per month: unlimited → 1,000", "Profitable products: off → on"],
    }]);
  });

  it("forgets a cell that is set back to what is saved", () => {
    expect(editDraft(editDraft({}, starter, "bulk_lister", false), starter, "bulk_lister", true)).toEqual({});
  });
});
