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
      const price = page.locator("#eb-price");
      assert.equal(await price.count(), key === "ebay" ? 1 : 0);
      if (key === "ebay") {
        const result = page.locator(".eb-totals");
        assert.match(await result.innerText(), /\$10\.24/);
        await price.press("Home");
        assert.match(await result.innerText(), /Estimated loss/);
        await price.press("End");
        assert.match(await result.innerText(), /Estimated profit/);
      }
      const steps = page.locator(".flow-steps button");
      assert.equal(await page.locator("#workflow").count(), 1);
      await page.locator(".flow-steps").scrollIntoViewIfNeeded();
      await steps.nth(1).click();
      assert.equal(await steps.nth(1).getAttribute("aria-pressed"), "true");
      await page.locator(".flow-actions button").click();
      assert.equal(await steps.nth(2).getAttribute("aria-pressed"), "true");
      if (key === "shopify") {
        await page.getByLabel("Next store", { exact: true }).click();
        await page.getByAltText("Kitchen sample store").waitFor();
      }
      await page.getByLabel("Next tools", { exact: true }).click();
      await page.waitForFunction(
        () => document.querySelector(".flow-rail").scrollLeft > 0,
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
  page.setDefaultTimeout(5000);
  for (const width of [320, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const openMenu = async (label) => {
      if (width < 1024)
        await page.getByRole("button", { name: "Open menu" }).click();
      await page.locator("#open-" + label).click();
      await page.locator("#menu-" + label).waitFor();
    };
    await openMenu("Products");
    await page.getByText("Product research demo", { exact: true }).click();
    await page.locator(".ss-results").waitFor();
    await page.getByLabel("Search examples").fill("lantern");
    assert.equal(await page.locator(".ss-results article").count(), 2);
    await page.locator(".ss-results button").first().click();
    await page.getByText("Shortlist (1)").click();
    await page
      .locator('.ss-research-tabs a[aria-current="page"]')
      .filter({ hasText: "Shortlist" })
      .waitFor();
    assert.equal(await page.locator(".ss-results article").count(), 1);
    await page.getByText("Market insights", { exact: true }).click();
    await page
      .locator('.ss-research-tabs a[aria-current="page"]')
      .filter({ hasText: "Market insights" })
      .waitFor();
    assert.equal(await page.locator(".ss-results article").count(), 3);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await openMenu("Resources");
    await page
      .locator("#menu-Resources a")
      .filter({ hasText: "Title checker" })
      .click();
    await page.locator("#listing").fill("LED lantern");
    await page.locator("#terms").fill("LED, Camping, camping");
    await page.getByText("+ camping", { exact: true }).click();
    assert.equal(
      await page.locator("#listing").inputValue(),
      "LED lantern camping",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.locator("#roas input").first().fill("50");
    assert.match(await page.locator("#roas p").innerText(), /7.00x/);
    await page.locator("#batch-input").fill("Lamp, 29, 12, 2");
    assert.match(await page.locator(".ss-check-row").innerText(), /11.00/);
    await page.locator("#calendar input[type=date]").fill("2028-03-10");
    assert.match(
      await page.locator("#calendar a").getAttribute("href"),
      /20280225/,
    );
    await openMenu("Solutions");
    await page
      .locator("#menu-Solutions a")
      .filter({ hasText: "Bulk listing" })
      .click();
    await page
      .locator(".ss-tour-body button[aria-pressed=true]")
      .filter({ hasText: "Bulk listing" })
      .waitFor();
    await page.getByRole("button", { name: "Play tour" }).click();
    await page.getByRole("button", { name: "Pause tour" }).click();
    await page
      .locator("#seller-guide")
      .getByText("Resellers", { exact: true })
      .click();
    await page
      .locator("#seller-guide")
      .getByText("Decide what to restock")
      .waitFor();
    await page
      .locator("#reports")
      .getByText("Gross sales", { exact: true })
      .click();
    assert.match(
      await page.locator(".ss-bar strong").first().innerText(),
      /[$]/,
    );
    await page.locator("#academy").getByLabel("Previous lesson").click();
    await page.locator("#academy").getByText("Lesson 4 of 4").waitFor();
    await page.locator("#updates select").selectOption("fr");
    await page.getByText("Premiers pas").waitFor();
    await page.locator(".ss-bar").first().click();
    await page.locator(".ss-results").waitFor();
    assert.equal(await page.locator(".ss-results article").count(), 1);
    await page.locator(".ss-research-tabs").getByText("Ad examples").click();
    await page.getByText("Click rate", { exact: false }).first().waitFor();
    await page.goto(origin + "/pricing");
    await page.getByLabel("Active listings").fill("501");
    await page.getByText("Pro covers", { exact: false }).waitFor();
    await page.getByText("Compare subscription limits").click();
    await page.locator(".ss-comparison table").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.goto(origin + "/ebay");
    await page.locator(".ss-hero").waitFor();
    console.log("Navigation and demo tools passed", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
