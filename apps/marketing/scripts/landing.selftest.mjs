// Run alongside the local marketing Vite server. No email or payment requests.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const origin = "http://localhost:3000";
const browser = await chromium.launch();
const page = await browser.newPage({ reducedMotion: "reduce" });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.route("**/*", (route) =>
  new URL(route.request().url()).origin === origin
    ? route.continue()
    : route.abort(),
);
const themes = { ebay: "#1853d6", shopify: "#066940", both: "#5c34c4" };
function luminance(hex) {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
try {
  for (const [key, hex] of Object.entries(themes)) {
    const contrast = 1.05 / (luminance(hex) + 0.05);
    assert.ok(contrast >= 4.5);
    console.log(key, hex, contrast.toFixed(2), "on white");
  }
  await page.goto(origin, { waitUntil: "networkidle" });
  const selector = page.locator(".ss-switch");
  const choices = [
    ["eBay", "ebay", "/ebay"],
    ["Shopify", "shopify", "/shopify"],
    ["Both platforms", "both", "/bundle"],
  ];
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    for (const [name, key, path] of choices) {
      await selector.getByText(name, { exact: true }).click();
      await page.waitForURL(origin + path);
      await page.locator(".ss-site[data-platform=" + key + "]").waitFor();
      assert.equal(
        await page
          .locator(".ss-site")
          .evaluate((el) =>
            getComputedStyle(el).getPropertyValue("--ss-accent").trim(),
          ),
        themes[key],
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const tools = page.locator(".ss-tools button");
      await tools.nth(1).click();
      assert.equal(await tools.nth(1).getAttribute("aria-pressed"), "true");
      if (key === "ebay") {
        assert.equal(
          await page.locator(".ss-hero .ss-primary").getAttribute("href"),
          "/signup?plan=trial",
        );
      } else {
        assert.equal(await page.locator("a[href^='/signup']").count(), 0);
        assert.match(
          await page.locator(".ss-interest a").getAttribute("href"),
          /^mailto:contact@sellersuit\.com\?subject=/,
        );
      }
      if (width < 1024)
        await page.getByRole("button", { name: "Open menu" }).click();
      await page
        .locator("#main-nav")
        .getByText("Pricing", { exact: true })
        .click();
      await page.locator(".ss-pricing").waitFor();
      assert.equal(
        await selector.locator('[aria-current="page"]').innerText(),
        name,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (key === "ebay") {
        assert.equal(
          await page.locator(".ss-plans a").nth(1).getAttribute("href"),
          "/signup?plan=starter",
        );
        await page.getByRole("button", { name: "Yearly" }).click();
        assert.equal(
          await page.locator(".ss-plans a").nth(1).getAttribute("href"),
          "/signup",
        );
      } else {
        assert.equal(await page.locator("a[href^='/signup']").count(), 0);
        await page.locator(".ss-interest a").waitFor();
      }
      await page.goBack();
      await page.locator(".ss-hero").waitFor();
    }
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
