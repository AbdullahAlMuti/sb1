/**
 * Central registry of React Query keys for the admin app.
 *
 * One namespace per data type. Every hook reads from here and every mutation
 * invalidates from here, so there is a single source of truth for cache
 * identity — no more ad-hoc string keys drifting across pages.
 */
export type ListParams = Record<string, unknown> | undefined;

function entity(name: string) {
  return {
    all: [name] as const,
    list: (params?: ListParams) => [name, "list", params ?? {}] as const,
    detail: (id: string) => [name, "detail", id] as const,
  };
}

export const keys = {
  users: entity("users"),
  notices: entity("notices"),
  coupons: entity("coupons"),
  plans: entity("plans"),
  planPrices: entity("plan_prices"),
  planFeatures: entity("plan_features"),
  subscriptions: entity("subscriptions"),
  checkoutSessions: entity("checkout_sessions"),
  catalogMustSell: entity("must_sell_items"),
  catalogProfitable: entity("profitable_products"),
  catalogSuppliers: entity("product_suppliers"),
  catalogCategories: entity("product_categories"),
  catalogRecommendations: entity("must_sell_recommendations"),
  catalogSettings: entity("product_smart_settings"),
  catalogAnalytics: entity("catalog_analytics"),
  catalogAutomationLogs: entity("product_automation_logs"),
  audit: entity("admin_audit_logs"),
  queues: entity("admin_queues"),
  syncHealth: entity("ebay_sync_health"),
  extensionDevices: entity("extension_devices"),
  featureFlags: entity("app_feature_flags"),
  stripeEvents: entity("stripe_events"),
  storeDesigns: entity("store_designs"),
  shopifyPages: entity("shopify_page_settings"),
  settings: entity("admin_settings"),
  appConfig: entity("app_config"),
  listingTemplates: entity("listing_templates"),
  descriptionRules: entity("description_config"),
  mustSell: entity("must_sell_products"),
  overview: entity("admin_overview"),
} as const;

export type EntityKey = keyof typeof keys;
