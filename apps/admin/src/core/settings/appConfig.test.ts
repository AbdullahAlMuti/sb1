import { expect, it, vi } from "vitest";
import { ChangedElsewhere } from "./draft";

let reply: { data?: unknown; error?: { message: string } | null } = {};
const rpc = vi.fn(async (..._args: unknown[]) => reply);
vi.mock("sonner", () => ({ toast: {} }));
vi.mock("@repo/api-client/supabase/client", () => ({ supabase: { rpc }, getFunctionErrorMessage: async () => null }));
const { saveVersioned } = await import("./appConfig");

it("sends the version the edit started from and returns the answer", async () => {
  reply = { data: "id-1", error: null };
  await expect(saveVersioned("save", { p_version: "v1" })).resolves.toBe("id-1");
  expect(rpc).toHaveBeenCalledWith("save", { p_version: "v1" });
});

it("tells apart a save that came too late from another error", async () => {
  reply = { error: { message: "changed_elsewhere" } };
  await expect(saveVersioned("save", {})).rejects.toBeInstanceOf(ChangedElsewhere);
  reply = { error: { message: "Write the version like 1.5.0." } };
  await expect(saveVersioned("save", {})).rejects.toEqual({ message: "Write the version like 1.5.0." });
});
