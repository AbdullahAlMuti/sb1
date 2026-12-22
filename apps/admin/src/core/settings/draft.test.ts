import { describe, expect, it } from "vitest";
import { nextEdit, readOld } from "./draft";

describe("nextEdit", () => {
  it("remembers the version the edit started from", () => {
    const first = nextEdit(null, "a", "v1", "ab");
    expect(first).toEqual({ value: "ab", base: "v1" });
    expect(nextEdit(first, "a", "v2", "abc")).toEqual({ value: "abc", base: "v1" });
  });
  it("is no edit when the saved value is typed back", () => {
    expect(nextEdit({ value: ["x"], base: "v1" }, ["a"], "v1", ["a"])).toBeNull();
  });
});

describe("readOld", () => {
  it("reads what the log stored", () => {
    expect(readOld('"text"')).toBe("text");
    expect(readOld('{"a":1}')).toEqual({ a: 1 });
  });
  it("skips entries it cannot read", () => {
    expect(readOld("not json")).toBeNull();
    expect(readOld(null)).toBeNull();
  });
});
