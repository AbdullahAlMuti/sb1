import { expect, it } from "vitest";
import { aiAlertItem } from "./aiAlert";

it("says what stopped the AI and how often it failed", () => {
  expect(aiAlertItem({ message: "limit", metadata: { count: 12 } })).toMatchObject({ sub: expect.stringMatching(/limit/), end: "12 failed" });
  expect(aiAlertItem({ message: "something new", metadata: null })).toMatchObject({ sub: "The AI service did not answer", end: "1 failed" });
});
