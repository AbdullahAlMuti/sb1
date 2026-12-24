import { useQuery } from "@tanstack/react-query";
import { keys } from "@/core/data/keys";
import { useAdminMutation } from "@/core/data/mutate";
import { rpc } from "@/core/data/resource";
import { checkSoon, type MustSellProduct, type MustSellSettings } from "./must-sell";

const changed = [keys.mustSell.all, keys.audit.all];

const PLAIN: Record<string, string> = {
  not_allowed: "Only an admin can change this list.",
  not_found: "This product is no longer on the list. Refresh the page.",
};
/** Changes something, with the server's short codes in plain words. */
const change = <T,>(fn: string, args?: Record<string, unknown>) =>
  rpc<T>(fn, args).catch((error) => {
    throw PLAIN[error?.message] ? new Error(PLAIN[error.message]) : error;
  });

export function useMustSell() {
  return useQuery({
    queryKey: keys.mustSell.list(),
    queryFn: () => rpc<{ settings: MustSellSettings; products: MustSellProduct[] }>("must_sell_admin"),
    refetchInterval: (q) => (q.state.data?.products.some((p) => p.status === "reading" && !p.hidden) ? 10_000 : 60_000),
    refetchOnWindowFocus: "always",
    // Draw again after every look, also when nothing changed: "5 minutes ago" grows old.
    notifyOnChangeProps: "all",
  });
}

export interface AddResult {
  added: number;
  /** Links that were on the list already. */
  existing: string[];
  refused: string[];
}

export function useAddLinks() {
  return useAdminMutation<string[], AddResult>((urls) => change("must_sell_add", { p_urls: urls }), { invalidate: changed });
}

export type EditAction = "hide" | "show" | "check" | "top" | "remove";

const DONE: Record<Exclude<EditAction, "check">, string> = {
  hide: "Hidden from sellers",
  show: "No longer hidden",
  top: "Moved to the top",
  remove: "Removed",
};

export function useEditProduct(settings: MustSellSettings) {
  return useAdminMutation<{ id: string; action: EditAction }>(({ id, action }) => change("must_sell_edit", { p_id: id, p_action: action }), {
    invalidate: changed,
    successMessage: (_, v) => (v.action === "check" ? checkSoon(settings) : DONE[v.action]),
  });
}

export function useSetHours() {
  return useAdminMutation<number>((hours) => change("must_sell_set_hours", { p_hours: hours }), {
    invalidate: [keys.mustSell.all],
    successMessage: "Saved. It counts from the next check of each product.",
  });
}

export function useContinueChecking() {
  return useAdminMutation(() => change("must_sell_continue"), { invalidate: [keys.mustSell.all], successMessage: "Checking goes on" });
}
