import { expect, it, vi } from "vitest";
import { adminRoutes, navItems } from "./routes";

vi.mock("@repo/api-client/supabase/client", () => ({ supabase: {} })); // needs a browser

it("opens the Must Sell page from the eBay menu, not Products", () => {
  expect(navItems.find((n) => n.path === "must-sell")).toMatchObject({ label: "Must Sell", group: "eBay" });
  expect(adminRoutes.filter((r) => r.redirectFrom?.includes("must-sell"))).toEqual([]);
});
