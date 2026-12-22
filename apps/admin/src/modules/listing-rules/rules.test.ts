import { describe, expect, it } from "vitest";
import { addSection, inOrder, isFixedText, layoutProblem, moveSection, parseLines, removeSection, titleProblem, type Section } from "./rules";

const part = (key: string, order: number, more: Partial<Section> = {}): Section => ({
  key, type: "custom", enabled: true, order, title: key, ai_guidance: "write", static_html: null, ...more,
});
const parts = [part("opening", 1, { type: "opening" }), part("features", 2, { type: "features" }), part("extra", 3)];
const layout = (sections: Section[], prompt = "{title} {sections_guidance}") => ({ sections, prompt_skeleton: prompt, output_format: "html_ebay_safe" });

describe("word lists", () => {
  it("keeps one entry per line and drops blanks and repeats", () => {
    expect(parseLines(" Amazon \n\namazon\nJohnson, Inc")).toEqual(["Amazon", "Johnson, Inc"]);
  });
});

describe("description parts", () => {
  it("sorts by the saved order and numbers from one", () => {
    expect(inOrder([part("b", 9), part("a", 4)]).map((s) => [s.key, s.order])).toEqual([["a", 1], ["b", 2]]);
  });
  it("moves a part and stops at the ends", () => {
    expect(moveSection(parts, 2, -1).map((s) => [s.key, s.order])).toEqual([["opening", 1], ["extra", 2], ["features", 3]]);
    expect(moveSection(parts, 0, -1)).toBe(parts);
    expect(moveSection(parts, 2, 1)).toBe(parts);
  });
  it("removes added parts but never the built-in ones", () => {
    expect(removeSection(parts, "extra").map((s) => s.key)).toEqual(["opening", "features"]);
    expect(removeSection(parts, "opening")).toHaveLength(3);
  });
  it("adds a part under a key that is still free", () => {
    const two = addSection(addSection(parts, "ai"), "fixed");
    expect(two.slice(3).map((s) => [s.key, s.order, isFixedText(s)])).toEqual([["custom_1", 4, false], ["custom_2", 5, true]]);
  });
});

describe("checks before saving", () => {
  it("keeps the product in the title instructions", () => {
    expect(titleProblem("Write about {title}")).toBeNull();
    expect(titleProblem("Write a title")).toMatch(/\{title\}/);
    expect(titleProblem("  ")).toMatch(/empty/);
  });
  it("accepts a complete description", () => {
    expect(layoutProblem(layout(parts))).toBeNull();
  });
  it("wants text only for parts that are on", () => {
    const empty = part("extra", 3, { ai_guidance: "" });
    expect(layoutProblem(layout([parts[0], empty]))).toMatch(/extra/);
    expect(layoutProblem(layout([parts[0], { ...empty, enabled: false }]))).toBeNull();
  });
  it("lets the heading go without text", () => {
    expect(layoutProblem(layout([part("title", 1, { type: "opening", ai_guidance: null })]))).toBeNull();
  });
  it("keeps the fields the server fills in", () => {
    expect(layoutProblem(layout(parts, "{title}"))).toMatch(/sections_guidance/);
    expect(layoutProblem(layout(parts.map((p) => ({ ...p, enabled: false }))))).toMatch(/at least one/);
  });
});
