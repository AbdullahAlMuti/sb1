import { expect, it } from "vitest";
import { filterDevices, type Device } from "./devices";

const device = (id: string, userEmail: string, status: string, extensionVersion: string | null): Device => ({
  id, userId: id, userEmail, status, extensionVersion, deviceName: null, browser: "Chrome", createdAt: "", lastSeenAt: null, revokedAt: null, revokeReason: null,
});
const all = [device("a1", "ana@example.com", "active", "1.3.1"), device("b2", "ben@example.com", "revoked", null)];
const ids = (status: string, q: string) => filterDevices(all, status, q).map((d) => d.id);

it("filters devices by status and text", () => {
  expect(ids("all", "")).toEqual(["a1", "b2"]);
  expect(ids("revoked", "")).toEqual(["b2"]);
  expect(ids("all", " ANA ")).toEqual(["a1"]);
  expect(ids("all", "1.3")).toEqual(["a1"]);
  expect(ids("revoked", "ana")).toEqual([]);
});
