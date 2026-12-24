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
const titleRules = page(() => import("@/modules/listing-rules/TitlesPage"));
const descriptionRules = page(() => import("@/modules/listing-rules/DescriptionsPage"));
const wordRules = page(() => import("@/modules/listing-rules/WordsPage"));
const mustSell = page(() => import("@/modules/ebay/must-sell/MustSellPage"));
const templates = page(() => import("@/modules/ebay/TemplatesPage"));
const template = page(() => import("@/modules/ebay/TemplatePage"));
const ebayMenu = page(() => import("@/modules/ebay/MenuPage"));
const startingPrices = page(() => import("@/modules/ebay/StartingPricesPage"));
const extensionAccess = page(() => import("@/modules/ebay/ExtensionAccessPage"));
const tryRules = page(() => import("@/modules/listing-rules/TryPage"));
const devices = page(() => import("@/modules/extension/DevicesPage"));
const connecting = page(() => import("@/modules/extension/ConnectingPage"));
const ai = page(() => import("@/modules/settings/AiPage"));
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
const ruleTabs = [
  { to: "/listing-rules", label: "Titles" },
  { to: "/listing-rules/descriptions", label: "Descriptions" },
  { to: "/listing-rules/templates", label: "Templates" },
  { to: "/listing-rules/words", label: "Blocked words" },
  { to: "/listing-rules/try", label: "Try it" },
];
const extensionTabs = [{ to: "/extension", label: "Devices" }, { to: "/extension/access", label: "Version and suppliers" }, { to: "/extension/connecting", label: "Connecting" }];
const settingsTabs = [{ to: "/settings", label: "AI" }, { to: "/settings/audit-log", label: "Audit log" }];

export interface AdminRouteDef {
  path: string;
  element: ReactNode;
  /** When set, the route is also the index ("/") element. */
  index?: boolean;
  /** Present => shown in the menu, in this order. */
  label?: string;
  /** Menu heading; without one the item is shared by both marketplaces. */
  group?: "eBay" | "Shopify";
  /** Name in the search of a page that is not in the menu, and the page it belongs to. */
  title?: string;
  place?: string;
  /** Other words the search finds it by. */
  words?: string;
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
    path: "overview", index: true, label: "Home", words: "overview dashboard", ...overview, prefetch: prefetchOverview,
    redirectFrom: ["dashboard", "workspaces", "reports", "ops/*"],
  },
  { path: "users", label: "Customers", words: "users accounts credits", ...users, prefetch: prefetchUsers, redirectFrom: ["roles", "credits"] },
  { path: "users/:userId", ...user },
  { path: "payments", label: "Payments", words: "refund stripe invoice sales", ...payments, redirectFrom: ["billing", "billing/stripe-events", "subscriptions"] },
  { path: "messages", label: "Messages", words: "inbox contact", load: inbox.load, element: withTabs(messageTabs, inbox.element) },
  { path: "messages/notices", title: "Notices", place: "Messages", words: "announcement", element: withTabs(messageTabs, notices.element), redirectFrom: ["notices", "notifications"] },
  { path: "plans", label: "Plans", words: "price subscription trial", load: plans.load, element: withTabs(planTabs, plans.element) },
  { path: "plans/features", title: "Features", place: "Plans", words: "limits pause", element: withTabs(planTabs, features.element) },
  { path: "plans/coupons", title: "Coupons", place: "Plans", words: "discount code", element: withTabs(planTabs, coupons.element), redirectFrom: ["coupons"] },
  { path: "plans/:id/features", ...planFeatures },
  { path: "plans/:id/prices", ...planPrices },

  { path: "ebay", label: "Orders", group: "eBay", words: "sync sellers", ...ebayOrders, prefetch: prefetchEbay, redirectFrom: ["ebay-app/*"] },
  {
    path: "products", label: "Products", group: "eBay", load: products.load, element: withTabs(productTabs, products.element),
    redirectFrom: ["profitable-products", "best-selling", "product-intelligence", "products/recommendations", "products/analytics", "products/settings"],
  },
  { path: "products/taxonomy", title: "Suppliers and categories", place: "eBay products", element: withTabs(productTabs, taxonomy.element) },
  { path: "must-sell", label: "Must Sell", group: "eBay", words: "paste supplier links price stock check one click", ...mustSell },
  {
    path: "listing-rules", label: "Listing rules", group: "eBay", words: "title instructions prompt ai", load: titleRules.load, element: withTabs(ruleTabs, titleRules.element),
    redirectFrom: ["prompts"],
  },
  {
    path: "listing-rules/descriptions", title: "Descriptions", place: "Listing rules", words: "template parts shipping returns prompt ai", element: withTabs(ruleTabs, descriptionRules.element),
    redirectFrom: ["description-config"],
  },
  { path: "listing-rules/templates", title: "Listing templates", place: "Listing rules", words: "design html description layout", element: withTabs(ruleTabs, templates.element) },
  { path: "listing-rules/templates/:id", ...template },
  { path: "listing-rules/words", title: "Blocked words", place: "Listing rules", words: "brand vero supplier promises banned", element: withTabs(ruleTabs, wordRules.element) },
  { path: "listing-rules/try", title: "Try the rules", place: "Listing rules", words: "test ai", element: withTabs(ruleTabs, tryRules.element) },
  {
    path: "extension", label: "Extension", group: "eBay", words: "devices version chrome", load: devices.load, element: withTabs(extensionTabs, devices.element),
    redirectFrom: ["extension-control", "automation"],
  },
  { path: "extension/access", title: "Version and suppliers", place: "Extension", words: "minimum update amazon walmart aliexpress pause", element: withTabs(extensionTabs, extensionAccess.element) },
  { path: "extension/connecting", title: "Connecting", place: "Extension", words: "pairing code sign-in switch", element: withTabs(extensionTabs, connecting.element) },

  { path: "ebay/menu", label: "Pages", group: "eBay", words: "menu order hide rename", ...ebayMenu },
  { path: "ebay/starting-prices", label: "Starting prices", group: "eBay", words: "profit margin fee default new customers", ...startingPrices },

  { path: "shopify/designs", label: "Store designs", group: "Shopify", ...shopifyDesigns, redirectFrom: ["shopify", "shopify-app/*"] },
  { path: "shopify/menu", label: "Pages", group: "Shopify", words: "menu order hide", ...shopifyMenu },

  {
    path: "settings", label: "Settings", words: "ai model openai key", load: ai.load, element: withTabs(settingsTabs, ai.element),
    redirectFrom: ["ai", "ai-settings"],
  },
  { path: "settings/audit-log", title: "Audit log", place: "Settings", words: "history actions", element: withTabs(settingsTabs, audit.element), redirectFrom: ["audit", "audit-logs"] },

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

/** Every page the search can open. */
export const searchEntries = adminRoutes
  .filter((r) => r.label || r.title)
  .map((r) => ({ to: `/${r.path}`, title: r.label && r.group ? `${r.group} ${r.label.toLowerCase()}` : (r.label ?? r.title)!, place: r.place, words: r.words }));

export function preloadPages() {
  for (const r of adminRoutes) if (r.label) r.load?.().catch(() => undefined);
}
