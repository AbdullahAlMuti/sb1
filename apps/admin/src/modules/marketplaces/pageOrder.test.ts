import { expect, it } from "vitest";
import { movePage } from "./pageOrder";

const pages = ["a", "b", "c"].map((k, i) => ({ page_key: k, name: k, route: `/${k}`, is_visible: true, sort_order: i }));

it("returns only the pages that change place", () => {
  expect(movePage(pages, "b", -1)).toEqual([{ page_key: "b", sort_order: 0 }, { page_key: "a", sort_order: 1 }]);
  expect(movePage(pages, "a", -1)).toEqual([]);
  expect(movePage(pages, "c", 1)).toEqual([]);
});

it("repairs two pages that share a number", () => {
  const tied = pages.map((p, i) => ({ ...p, sort_order: [0, 1, 1][i] }));
  expect(movePage(tied, "a", 1)).toEqual([{ page_key: "b", sort_order: 0 }, { page_key: "a", sort_order: 1 }, { page_key: "c", sort_order: 2 }]);
});
