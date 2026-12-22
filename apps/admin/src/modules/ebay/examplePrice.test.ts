import { expect, it } from "vitest";
import { examplePrice } from "./examplePrice";

const prices = { profitMarginPercent: 25, minimumProfit: 5, shippingBuffer: 3, fixedHandlingFee: 0, marketplaceFeePercent: 13.25, currencyBufferPercent: 2, perOrderFee: 0.3, roundingRule: "END_99" };

it("prices like the server does", () => {
  const price = examplePrice(prices, 30)!;
  expect(price).toMatch(/^\$\d+\.99$/);
  // Cost, reserves, eBay's share and a quarter profit all fit in the price.
  expect(Number(price.slice(1)) * (1 - 0.1325) - 0.3 - 33).toBeGreaterThanOrEqual(7.5);
});

it("has no price when the fees leave no room", () => {
  expect(examplePrice({ ...prices, marketplaceFeePercent: 100 }, 30)).toBeNull();
});
