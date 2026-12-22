/** Every page in the eBay customer's side menu, in its original order. */
export const EBAY_PAGES = [
  { key: "overview", label: "Overview", path: "/dashboard/ebay" },
  { key: "listings", label: "Listings", path: "/dashboard/ebay/listings" },
  { key: "orders", label: "Orders", path: "/dashboard/ebay/orders" },
  { key: "bulk-lister", label: "Bulk Lister", path: "/dashboard/ebay/bulk-lister" },
  { key: "listing-templates", label: "Listing Template", path: "/dashboard/ebay/templates" },
  { key: "auto-orders", label: "Auto Orders", path: "/dashboard/ebay/auto-orders" },
  { key: "product-research", label: "Product Research", path: "/dashboard/ebay/product-research" },
  { key: "must-sell", label: "Must Sell", path: "/dashboard/ebay/must-sell" },
  { key: "profitable-products", label: "Profitable Products", path: "/dashboard/ebay/profitable-products" },
  { key: "calculator", label: "Calculator", path: "/dashboard/ebay/calculator" },
  { key: "extension", label: "Extension", path: "/dashboard/ebay/extension" },
] as const;

export type EbayPageKey = (typeof EBAY_PAGES)[number]["key"];

/** What the admin decides for one page. */
export interface MenuEntry {
  key: EbayPageKey;
  label: string;
  hidden: boolean;
}

/** The page customers land on; it always stays in the menu. */
export const HOME_PAGE: EbayPageKey = "overview";

/**
 * The whole menu as the admin arranged it. Pages the saved menu does not know
 * yet follow the page they normally come after, so a new page never gets lost.
 */
export function ebayMenu(saved: unknown): MenuEntry[] {
  const menu: MenuEntry[] = [];
  for (const entry of Array.isArray(saved) ? saved : []) {
    const page = EBAY_PAGES.find((p) => p.key === entry?.key);
    if (!page || menu.some((m) => m.key === page.key)) continue;
    const label = typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : page.label;
    menu.push({ key: page.key, label, hidden: entry.hidden === true && page.key !== HOME_PAGE });
  }
  EBAY_PAGES.forEach((page, i) => {
    if (menu.some((m) => m.key === page.key)) return;
    const before = i === 0 ? -1 : menu.findIndex((m) => m.key === EBAY_PAGES[i - 1].key);
    menu.splice(before + 1, 0, { key: page.key, label: page.label, hidden: false });
  });
  return menu;
}
