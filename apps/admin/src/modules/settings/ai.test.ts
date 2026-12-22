import { expect, it } from "vitest";
import { keyProblem } from "./ai";

it("accepts what the server accepts and leaves an empty field alone", () => {
  expect(keyProblem("")).toBeNull();
  expect(keyProblem(` sk-${"a".repeat(30)} `)).toBeNull();
  expect(keyProblem("sk-short")).not.toBeNull();
  expect(keyProblem("a".repeat(40))).not.toBeNull();
  expect(keyProblem(`sk-${"a".repeat(20)} ${"b".repeat(20)}`)).not.toBeNull();
});
