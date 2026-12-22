import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChangedElsewhere } from "./draft";

/** A pretend database: remembers each call and answers with `reply`. */
const calls: unknown[][] = [];
let reply: { data?: unknown; error?: unknown } = {};
const warn = vi.fn();

vi.mock("sonner", () => ({ toast: { warning: (m: string) => warn(m) } }));
vi.mock("@repo/api-client/supabase/client", () => {
  const chain: unknown = new Proxy({}, {
    get: (_, name: string) =>
      name === "then" ? (done: (v: unknown) => void) => done(reply) : (...args: unknown[]) => { calls.push([name, ...args]); return chain; },
  });
  return { supabase: chain, getFunctionErrorMessage: async () => null };
});

const { recordChange, writeSetting } = await import("./store");
const ref = { entityType: "admin_settings", entityId: "k" } as const;

beforeEach(() => { calls.length = 0; warn.mockClear(); });

describe("writeSetting", () => {
  it("changes the row only at the version the edit started from", async () => {
    reply = { data: [{ key: "k" }] };
    await writeSetting("k", "new", "v1");
    expect(calls).toContainEqual(["eq", "key", "k"]);
    expect(calls).toContainEqual(["eq", "updated_at", "v1"]);
  });
  it("refuses when someone else saved first", async () => {
    reply = { data: [] };
    await expect(writeSetting("k", "new", "v1")).rejects.toBeInstanceOf(ChangedElsewhere);
  });
  it("creates a setting that was never saved", async () => {
    reply = {};
    await writeSetting("k", "new", "");
    expect(calls).toContainEqual(["insert", { key: "k", value: "new" }]);
  });
  it("passes a database error on", async () => {
    reply = { error: { message: "no" } };
    await expect(writeSetting("k", "new", "v1")).rejects.toEqual({ message: "no" });
  });
});

describe("recordChange", () => {
  it("files the old value so it can be brought back", async () => {
    reply = {};
    await recordChange(ref, "changed", "old", "new");
    expect(calls[0]).toMatchObject(["rpc", "log_admin_action", { p_entity_id: "k", p_old_value: '"old"', p_new_value: '"new"' }]);
    expect(warn).not.toHaveBeenCalled();
  });
  it("says so when the old value could not be kept", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    reply = { error: { message: "no" } };
    await recordChange(ref, "changed", "old", "new");
    expect(warn).toHaveBeenCalledOnce();
  });
});
