import { beforeEach, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/core/data/resource", () => ({ rpc }));
import { collectCustomerData, PART_SIZE } from "./customerData";

const orders = Array.from({ length: PART_SIZE * 2 + 5 }, (_, id) => ({ id }));
const server = (count = orders.length) => (fn: string, a: { p_name: string; p_offset: number; p_limit: number }) => {
  if (fn === "start_customer_download_admin") return Promise.resolve([{ name: "ebay_orders", row_count: count }, { name: "listings", row_count: 0 }]);
  // Later parts answer first.
  return new Promise((ok) => setTimeout(() => ok(orders.slice(a.p_offset, a.p_offset + a.p_limit)), 10 - a.p_offset / PART_SIZE));
};

beforeEach(() => {
  rpc.mockReset();
});

it("puts every row in the file once and in order", async () => {
  rpc.mockImplementation(server());
  const progress = vi.fn();
  const file = await collectCustomerData("u", progress);
  expect(file.data).toEqual({ ebay_orders: orders, listings: [] });
  expect(progress).toHaveBeenLastCalledWith(3, 3);
});

it("refuses a file with missing rows", async () => {
  rpc.mockImplementation(server(orders.length + 1));
  await expect(collectCustomerData("u")).rejects.toThrow("Try again");
});

it("stops when one part fails", async () => {
  rpc.mockImplementation((fn: string) => (fn === "start_customer_download_admin" ? server()(fn, {} as never) : Promise.reject(new Error("no access"))));
  await expect(collectCustomerData("u")).rejects.toThrow("no access");
});
