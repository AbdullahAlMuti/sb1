import { describe, expect, it } from "vitest";
import type { Device } from "@/modules/extension/devices";
import { fromForm, menuProblem, moved, olderDevices, priceProblem, toForm, versionProblem } from "./controls";

const prices = { profitMarginPercent: 25, minimumProfit: 5, shippingBuffer: 3, fixedHandlingFee: 0, marketplaceFeePercent: 13.25, currencyBufferPercent: 2, perOrderFee: 0.3, roundingRule: "END_99" };

it("moves one item and stops at the ends", () => {
  expect(moved(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
  expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  expect(moved(["a", "b"], 1, 1)).toEqual(["a", "b"]);
});

it("asks for a name on every page", () => {
  expect(menuProblem([{ key: "orders", label: "Orders", hidden: false }])).toBeNull();
  expect(menuProblem([{ key: "orders", label: "  ", hidden: false }])).toMatch(/name/);
  expect(menuProblem([{ key: "orders", label: "x".repeat(31), hidden: false }])).toMatch(/name/);
});

describe("starting prices", () => {
  it("survive the form unchanged", () => expect(fromForm(toForm(prices))).toEqual(prices));
  it("must be sensible numbers", () => {
    const form = toForm(prices);
    expect(priceProblem(form)).toBeNull();
    for (const bad of ["", "-1", "abc", "1.234", "501"]) expect(priceProblem({ ...form, profitMarginPercent: bad })).toMatch(/^Profit must/);
  });
});

it("counts only connected devices on an older version", () => {
  const device = (status: string, extensionVersion: string | null) => ({ status, extensionVersion }) as Device;
  const devices = [device("active", "1.4.9"), device("active", "1.10.0"), device("revoked", "1.0.0"), device("active", null)];
  expect(olderDevices(devices, "1.5.0")).toBe(1);
  expect(versionProblem("1.5.0")).toBeNull();
  expect(versionProblem("v1.5")).toMatch(/1\.5\.0/);
});
