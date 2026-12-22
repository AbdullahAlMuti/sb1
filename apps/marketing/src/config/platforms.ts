export const platforms = {
  ebay: { name: "eBay", path: "/ebay", logo: "/logos/ebay.svg" },
  shopify: { name: "Shopify", path: "/shopify", logo: "/logos/shopify.svg" },
  both: { name: "Both platforms", path: "/bundle", logo: null },
} as const;
export type Platform = keyof typeof platforms;
