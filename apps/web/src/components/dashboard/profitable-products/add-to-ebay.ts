import type { CatalogItem } from "./catalog";
import { itemImages } from "./product-math";

/** The product shape the extension's eBay uploader expects. */
export function toEbayProduct(item: CatalogItem) {
  const cost = item.user_cost ?? 0;
  return {
    supplier: "sellersuit",
    sourceId: item.id,
    ebaySku: item.sku?.trim() || undefined,
    title: item.title.trim(),
    description: item.description?.trim() ?? "",
    images: itemImages(item),
    condition: "New",
    currency: "USD",
    price: cost,
    raw_supplier_price: cost,
    supplierPrice: cost,
    shippingCost: item.shipping_cost,
    finalPrice: item.price,
    ebayFinalPrice: item.price,
    // The catalog price is final: the user's markup rules must not be added to it.
    price_source: "manual",
    hasVariants: false,
    isSingleMode: true,
    variants: [],
  };
}

export type AddResult = { status: "opened" } | { status: "no_extension" } | { status: "failed"; error: string };

const HELLO_MS = 1500;
const FINISH_MS = 20_000;

/** Hand a product to the extension, which opens eBay and fills the listing. */
export function addToEbay(item: CatalogItem): Promise<AddResult> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const finish = (result: AddResult) => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(result);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      if (data?.type !== "SS_CATALOG_PRODUCT_STATUS" || data.requestId !== requestId) return;
      if (data.status === "opened") finish({ status: "opened" });
      else if (data.status === "failed") finish({ status: "failed", error: data.error || "Please try again." });
      else {
        clearTimeout(timer);
        timer = setTimeout(() => finish({ status: "failed", error: "The extension took too long. Please try again." }), FINISH_MS);
      }
    };
    let timer = setTimeout(() => finish({ status: "no_extension" }), HELLO_MS);
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "SS_ADD_CATALOG_PRODUCT", requestId, product: toEbayProduct(item) }, window.location.origin);
  });
}
