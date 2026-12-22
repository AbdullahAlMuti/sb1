import { expect, it } from "vitest";
import { audienceOf, audienceOptions, audienceRecord } from "./audience";

it("saves and reads back every choice", () => {
  for (const { value } of audienceOptions([{ id: "p1", display_name: "Pro" }])) expect(audienceOf(audienceRecord(value))).toBe(value);
  expect(audienceRecord("plan:p1")).toEqual({ target_audience: "plan", target_plan_id: "p1" });
});
