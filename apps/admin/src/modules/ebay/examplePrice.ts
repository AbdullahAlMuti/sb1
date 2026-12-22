// The very formula the server prices listings with.
import { calculatePrice } from "../../../../../supabase/functions/_shared/pricing-core.js";
import type { StartingPrices } from "./controls";

/** The eBay price of a product that costs `cost`, or null when the fees leave no room for one. */
export function examplePrice(prices: StartingPrices, cost: number): string | null {
  try {
    return `$${calculatePrice({ ...prices, formulaVersion: 2 }, cost, 0).finalPrice}`;
  } catch {
    return null;
  }
}
