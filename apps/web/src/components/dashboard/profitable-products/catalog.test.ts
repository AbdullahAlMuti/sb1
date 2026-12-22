import { beforeEach, expect, it, vi } from "vitest";

const answers: Record<string, { data: unknown; error: unknown }> = {};
const query = (table: string): any =>
  new Proxy({}, { get: (_, key) => (key === "then" ? (done: (a: unknown) => void) => done(answers[table]) : () => query(table)) });
vi.mock("@repo/api-client/supabase/client", () => ({ supabase: { from: (table: string) => query(table) } }));

beforeEach(() => {
  vi.resetModules();
  answers.profitable_products_catalog = { data: null, error: { code: "PGRST205" } };
  answers.profitable_products = { data: [{ id: "a", image_url: "main.jpg" }], error: null };
});

it("shows products from the table while the view doesn't exist", async () => {
  answers.profitable_product_images = { data: [{ product_id: "a", image_url: "1.jpg" }, { product_id: "a", image_url: "2.jpg" }], error: null };
  const { fetchCatalog } = await import("./catalog");
  expect(await fetchCatalog()).toEqual([{ id: "a", image_url: "main.jpg", images: ["1.jpg", "2.jpg"] }]);
});

it("still shows products when the extra photos can't be read", async () => {
  answers.profitable_product_images = { data: null, error: { code: "42501" } };
  const { fetchCatalog } = await import("./catalog");
  expect(await fetchCatalog()).toEqual([{ id: "a", image_url: "main.jpg", images: [] }]);
});
