import { describe, expect, it } from "vitest";
import { asOrderNumber, searchPages } from "./match";

const pages = [
  { to: "/plans", title: "Plans", words: "price subscription" },
  { to: "/extension", title: "Extension", place: "eBay", words: "device version" },
  { to: "/listing-rules/words", title: "Blocked words", place: "Listing rules", words: "brand vero" },
];
const found = (q: string) => searchPages(pages, q).map((p) => p.to);

describe("searchPages", () => {
  it("finds by title, place and other words", () => {
    expect(found("ext")).toEqual(["/extension"]);
    expect(found("ebay device")).toEqual(["/extension"]);
    expect(found("VERO")).toEqual(["/listing-rules/words"]);
  });
  it("needs every word", () => {
    expect(found("ebay brand")).toEqual([]);
  });
  it("puts a title match first", () => {
    expect(searchPages([{ to: "/a", title: "A", words: "plans" }, ...pages], "plan")[0].to).toBe("/plans");
  });
  it("shows the first pages before anything is typed", () => {
    expect(found("")).toHaveLength(3);
  });
});

describe("asOrderNumber", () => {
  it("accepts whole and partial eBay order numbers", () => {
    expect(asOrderNumber("12-34567-89012")).toBe("12-34567-89012");
    expect(asOrderNumber(" #12-345 ")).toBe("12-345");
  });
  it("ignores names, emails and short numbers", () => {
    for (const q of ["1234", "----------", "ana@x.com", "12-34 ab"]) expect(asOrderNumber(q)).toBeNull();
  });
});
