import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import MustSellPage from "./MustSellPage";
import { NOT_ASKED } from "./useChecker";

const now = new Date().toISOString();
const list = {
  data: {
    settings: { check_hours: 12, worker_id: "w1", last_worked_at: now, pause_code: null, pause_message: null },
    products: [{ id: "p1", supplier: "amazon", supplier_item_id: "B0TEST0001", url: "https://x", title: "Desk lamp", images: [], price_min: 18, price_max: 18, stock_state: "in_stock", stock_count: null, status: "showing", reason: null, hidden: false, failed_checks: 0, last_checked_at: now, created_at: now, sellers: 0 }],
  },
  dataUpdatedAt: Date.now(), isLoading: false, isError: false, isFetching: false, refetch: () => undefined,
};
const fake = vi.hoisted(() => ({ list: {} as object, checker: {} as object, action: () => ({ mutate: () => undefined, isPending: false }) }));
vi.mock("./useMustSell", () => ({ useMustSell: () => fake.list, useAddLinks: fake.action, useContinueChecking: fake.action, useEditProduct: fake.action, useSetHours: fake.action }));
vi.mock("./useChecker", async (original) => ({ ...(await original<object>()), useChecker: () => ({ state: fake.checker, turn: () => undefined }) }));

beforeEach(() => { fake.list = list; fake.checker = { ...NOT_ASKED, extension: "ready", on: true }; });

it("says that the list may be old when it could not be read again, and keeps it", () => {
  expect(renderToStaticMarkup(<MustSellPage />)).not.toContain("could not be refreshed");
  fake.list = { ...list, isError: true };
  const html = renderToStaticMarkup(<MustSellPage />);
  expect(html).toContain("This page could not be refreshed. What you see may be old.");
  expect(html).toContain("Try again");
  expect(html).toContain("Desk lamp");
});

it("does not blame the checker when only this page cannot read the list", () => {
  const dayAgo = Date.now() - 26 * 3_600_000;
  const settings = { ...list.data.settings, last_worked_at: new Date(dayAgo).toISOString() };
  fake.list = { ...list, data: { ...list.data, settings }, isError: true, dataUpdatedAt: dayAgo + 60_000 };
  expect(renderToStaticMarkup(<MustSellPage />)).not.toContain("Nothing was checked for a day");
});

it("keeps the switch reachable with the keyboard while it waits", () => {
  const button = () => renderToStaticMarkup(<MustSellPage />).match(/<button[^>]*role="switch"[^>]*>/)![0];
  fake.checker = { ...NOT_ASKED, extension: "ready", asked: true };
  expect(button()).toContain('aria-disabled="true"');
  expect(button()).not.toContain("disabled=\"\"");
  fake.checker = { ...NOT_ASKED, extension: "missing" };
  expect(button()).toContain("disabled=\"\"");
});

it("offers to turn checking on in the warning, when this computer can", () => {
  const settings = { ...list.data.settings, worker_id: null };
  fake.list = { ...list, data: { ...list.data, settings } };
  fake.checker = { ...NOT_ASKED, extension: "ready" };
  expect(renderToStaticMarkup(<MustSellPage />)).toContain("Turn on</button>");
  fake.checker = { ...NOT_ASKED, extension: "missing" };
  expect(renderToStaticMarkup(<MustSellPage />)).not.toContain("Turn on</button>");
});
