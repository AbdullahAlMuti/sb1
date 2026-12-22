import { describe, expect, it } from "vitest";
import { EBAY_PAGES, ebayMenu } from "./ebayMenu";

const keys = (saved: unknown) => ebayMenu(saved).map((m) => m.key);
const original = EBAY_PAGES.map((p) => p.key);

describe("ebayMenu", () => {
  it("is the original menu until something is saved, or when the saved value is broken", () => {
    for (const saved of [undefined, null, [], {}, "x", [null, 3]]) expect(keys(saved)).toEqual(original);
  });
  it("follows the saved names, order and hidden pages", () => {
    const [first, second] = ebayMenu([{ key: "orders", label: " Sales ", hidden: false }, { key: "listings", label: "Listings", hidden: true }]).filter((m) => ["orders", "listings"].includes(m.key));
    expect(first).toEqual({ key: "orders", label: "Sales", hidden: false });
    expect(second).toEqual({ key: "listings", label: "Listings", hidden: true });
  });
  it("puts a page the saved menu does not know after its usual neighbour", () => {
    const saved = ebayMenu([]).filter((m) => m.key !== "calculator").reverse();
    const menu = keys(saved);
    expect(menu).toHaveLength(original.length);
    expect(menu[menu.indexOf("profitable-products") + 1]).toBe("calculator");
  });
  it("drops unknown and repeated pages, and never hides the first page", () => {
    const menu = ebayMenu([{ key: "gone", label: "Gone", hidden: false }, { key: "overview", label: "", hidden: true }, { key: "overview", label: "Twice", hidden: false }]);
    expect(menu).toHaveLength(original.length);
    expect(menu.find((m) => m.key === "overview")).toEqual({ key: "overview", label: "Overview", hidden: false });
  });
});
