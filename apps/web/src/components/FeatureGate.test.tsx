import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ state: "on", isLoading: false }));
vi.mock("@repo/auth/hooks/useFeatureAccess", () => ({ useFeatureAccess: () => ({ status: () => access.state, isLoading: access.isLoading }) }));
vi.mock("@repo/auth/hooks/useEntitlement", () => ({ useEntitlement: () => ({ isPaid: true, isTrialing: false }) }));
vi.mock("./UpgradeModal", () => ({ UpgradeModal: () => null }));

import { FeatureGate } from "./FeatureGate";

const page = (state: string, isLoading = false) => {
  Object.assign(access, { state, isLoading });
  return renderToStaticMarkup(<MemoryRouter><FeatureGate flag="profitable_products"><p>the page</p></FeatureGate></MemoryRouter>);
};

it("shows the page when the feature is on", () => expect(page("on")).toBe("<p>the page</p>"));

it("offers an upgrade when the plan does not include it", () => {
  const html = page("off");
  expect(html).not.toContain("the page");
  expect(html).toContain("Profitable products");
  expect(html).toContain("Upgrade plan");
});

it("does not sell an upgrade for something paused for everyone", () => {
  const html = page("paused");
  expect(html).not.toContain("the page");
  expect(html).not.toContain("Upgrade");
});

it("shows nothing of the page while it is still asking", () => expect(page("on", true)).not.toContain("the page"));
