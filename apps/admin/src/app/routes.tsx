import { lazy, type ReactNode } from "react";
import { type QueryClient } from "@tanstack/react-query";
import { SectionTabs, type SectionTab } from "@/core/ui/SectionTabs";
import { prefetchOverview } from "@/modules/overview/useOverview";
import { prefetchEbay } from "@/modules/marketplaces/useEbay";
import { prefetchUsers } from "@/modules/users/useUsers";

/** A page whose code loads on demand; `load` fetches it ahead of time. */
function page(load: () => Promise<{ default: React.ComponentType }>) {
  const Component = lazy(load);
  return { element: <Component />, load };
}

const overview = page(() => import("@/modules/overview"));
const users = page(() => import("@/modules/users/UsersPage"));
const user = page(() => import("@/modules/users/UserPage"));
const payments = page(() => import("@/modules/billing/PaymentsPage"));
const inbox = page(() => import("@/modules/content/InboxPage"));
const notices = page(() => import("@/modules/content/notices"));
const products = page(() => import("@/modules/catalog/ProductsPage"));
const taxonomy = page(() => import("@/modules/catalog/taxonomy"));
const plans = page(() => import("@/pages/AdminPlans"));
const planFeatures = page(() => import("@/pages/AdminPlanFeatures"));
const features = page(() => import("@/modules/billing/FeaturesPage"));
const planPrices = page(() => import("@/pages/AdminPlanPrices"));
const coupons = page(() => import("@/modules/billing/coupons"));
const extension = page(() => import("@/pages/AdminExtension"));
const audit = page(() => import("@/modules/ops/AuditPage"));
const ebayOrders = page(() => import("@/modules/marketplaces/EbayOrdersPage"));
const shopifyDesigns = page(() => import("@/modules/marketplaces/ShopifyDesignsPage"));
const shopifyMenu = page(() => import("@/modules/marketplaces/ShopifyMenuPage"));
const blog = page(() => import("@/pages/AdminBlog"));
const blogEditor = page(() => import("@/pages/AdminBlogEditor"));

const withTabs = (tabs: SectionTab[], element: ReactNode) => <SectionTabs tabs={tabs}>{element}</SectionTabs>;
const messageTabs = [{ to: "/messages", label: "Inbox" }, { to: "/messages/notices", label: "Notices" }];
const productTabs = [{ to: "/products", label: "Products" }, { to: "/products/taxonomy", label: "Suppliers and categories" }];
const planTabs = [{ to: "/plans", label: "Plans" }, { to: "/plans/features", label: "Features" }, { to: "/plans/coupons", label: "Coupons" }];

export interface AdminRouteDef {
  path: string;
  element: ReactNode;
  /** When set, the route is also the index ("/") element. */
  index?: boolean;
  /** Present => shown in the menu, in this order. */
  label?: string;
  /** Menu heading; without one the item is shared by both marketplaces. */
  group?: "eBay" | "Shopify";
  load?: () => Promise<unknown>;
  /** Warms the page's first query when the menu item is hovered. */
  prefetch?: (queryClient: QueryClient) => void;
  /** Older paths that now lead here. */
  redirectFrom?: string[];
}

/**
 * The single source of truth for admin routing and the menu.
 *
 * One admin for both marketplaces: customers, payments and plans are shared,
 * because one person can use both. Only what belongs to a single marketplace
 * sits under its name.
 */
export const adminRoutes: AdminRouteDef[] = [
  {
    path: "overview", index: true, label: "Overview", ...overview, prefetch: prefetchOverview,
    redirectFrom: ["dashboard", "workspaces", "reports", "settings", "ops/*"],
  },
  { path: "users", label: "Users", ...users, prefetch: prefetchUsers, redirectFrom: ["roles", "credits"] },
  { path: "users/:userId", ...user },
  { path: "payments", label: "Payments", ...payments, redirectFrom: ["billing", "billing/stripe-events", "subscriptions"] },
  { path: "messages", label: "Messages", load: inbox.load, element: withTabs(messageTabs, inbox.element) },
  { path: "messages/notices", element: withTabs(messageTabs, notices.element), redirectFrom: ["notices", "notifications"] },
  { path: "plans", label: "Plans", load: plans.load, element: withTabs(planTabs, plans.element) },
  { path: "plans/features", element: withTabs(planTabs, features.element) },
  { path: "plans/coupons", element: withTabs(planTabs, coupons.element), redirectFrom: ["coupons"] },
  { path: "plans/:id/features", ...planFeatures },
  { path: "plans/:id/prices", ...planPrices },
  { path: "audit-logs", label: "Audit log", ...audit, redirectFrom: ["audit"] },

  { path: "ebay", label: "Orders", group: "eBay", ...ebayOrders, prefetch: prefetchEbay, redirectFrom: ["ebay-app/*"] },
  {
    path: "products", label: "Products", group: "eBay", load: products.load, element: withTabs(productTabs, products.element),
    redirectFrom: ["profitable-products", "must-sell", "best-selling", "product-intelligence", "products/recommendations", "products/analytics", "products/settings"],
  },
  { path: "products/taxonomy", element: withTabs(productTabs, taxonomy.element) },
  {
    path: "extension", label: "Extension", group: "eBay", ...extension,
    redirectFrom: ["ai", "ai-settings", "extension-control", "prompts", "automation", "description-config"],
  },

  { path: "shopify/designs", label: "Store designs", group: "Shopify", ...shopifyDesigns, redirectFrom: ["shopify", "shopify-app/*"] },
  { path: "shopify/menu", label: "Menu", group: "Shopify", ...shopifyMenu },

  // Kept by address only: posts are written here when needed.
  { path: "blog", ...blog },
  { path: "blog/new", ...blogEditor },
  { path: "blog/:id/edit", ...blogEditor },
];

/** Redirects that also carry a view. */
export const viewRedirects: Record<string, string> = { "checkout-sessions": "/payments?view=checkouts" };

export const navItems = adminRoutes
  .filter((r) => r.label)
  .map((r) => ({
    path: r.path,
    label: r.label!,
    group: r.group,
    preload: (queryClient: QueryClient) => {
      r.load?.().catch(() => undefined);
      r.prefetch?.(queryClient);
    },
  }));

export function preloadPages() {
  for (const r of adminRoutes) if (r.label) r.load?.().catch(() => undefined);
}
