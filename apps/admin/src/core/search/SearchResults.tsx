import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FEATURES } from "@repo/config/features";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@repo/ui/components/ui/command";
import { searchEntries } from "@/app/routes";
import { keys } from "@/core/data/keys";
import { rpc } from "@/core/data/resource";
import { day } from "@/core/format";
import { planName } from "@/modules/users/status";
import { usersQuery } from "@/modules/users/useUsers";
import { asOrderNumber, searchPages, type SearchPage } from "./match";

const PAGES: SearchPage[] = [
  ...searchEntries,
  ...FEATURES.map((f) => ({ to: "/plans/features", title: f.label, place: "Plans, features", words: "feature limit" })),
];

interface FoundOrder {
  order_id: string;
  user_id: string;
  customer: string | null;
  item_title: string | null;
  order_date: string | null;
}

const pageId = (p: SearchPage) => `page ${p.to} ${p.title}`;
const orderId = (o: FoundOrder) => `order ${o.user_id} ${o.order_id}`;

function Row({ value, title, sub, onSelect }: { value: string; title: string; sub?: string; onSelect: () => void }) {
  return (
    <CommandItem value={value} onSelect={onSelect} className="min-h-10 justify-between gap-4 rounded-lg px-3 text-[13px]">
      <span className="min-w-0 truncate">{title}</span>
      {sub && <span className="shrink-0 truncate text-xs text-muted-foreground">{sub}</span>}
    </CommandItem>
  );
}

/** Loads on first use, so it does not slow down the first page. */
export default function SearchResults({ onGo }: { onGo: (to: string) => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(text.trim()), 200);
    return () => clearTimeout(t);
  }, [text]);

  const shown = useDeferredValue(text);
  const pages = useMemo(() => searchPages(PAGES, shown), [shown]);
  const users = useQuery({ ...usersQuery({ tab: "all", search: query, page: 1 }), enabled: query.length >= 2, placeholderData: keepPreviousData });
  const order = asOrderNumber(query);
  const orders = useQuery({
    queryKey: [...keys.syncHealth.all, "find", order],
    enabled: !!order,
    queryFn: () => rpc<FoundOrder[]>("find_ebay_order_admin", { p_order_number: order }),
    retry: false,
  });
  const customers = query.length >= 2 && text.trim().length >= 2 ? (users.data?.rows ?? []).slice(0, 6) : [];
  const found = order ? (orders.data ?? []) : [];
  const waiting = text.trim() !== query || users.isFetching || orders.isFetching;
  const failed = users.isError || (!!order && orders.isError);
  const nothing = !pages.length && !customers.length && !found.length;

  // Enter always opens the top result, also when results arrive late.
  const first = pages[0] ? pageId(pages[0]) : found[0] ? orderId(found[0]) : customers[0] ? `customer ${customers[0].id}` : "";
  const [selected, setSelected] = useState(first);
  useEffect(() => setSelected(first), [first]);

  return (
    <Command shouldFilter={false} label="Search" value={selected} onValueChange={setSelected}>
      <CommandInput autoFocus value={text} onValueChange={setText} placeholder="Search customers, orders and settings" className="focus-visible:!ring-0 focus-visible:!ring-offset-0" />
      <CommandList className="max-h-[min(420px,60vh)] p-1">
        {pages.length > 0 && (
          <CommandGroup heading={text.trim() ? "Pages and settings" : "Go to"}>
            {pages.map((p) => <Row key={`${p.to}${p.title}`} value={pageId(p)} title={p.title} sub={p.place} onSelect={() => onGo(p.to)} />)}
          </CommandGroup>
        )}
        {found.length > 0 && (
          <CommandGroup heading="eBay orders">
            {found.map((o) => (
              <Row key={`${o.user_id}${o.order_id}`} value={orderId(o)} title={`${o.order_id} · ${o.item_title ?? "No title"}`} sub={`${o.customer ?? "Customer"} · ${day(o.order_date)}`} onSelect={() => onGo(`/users/${o.user_id}`)} />
            ))}
          </CommandGroup>
        )}
        {customers.length > 0 && (
          <CommandGroup heading="Customers">
            {customers.map((u) => (
              <Row key={u.id} value={`customer ${u.id}`} title={u.full_name ? `${u.full_name} · ${u.email ?? ""}` : u.email ?? "No name"} sub={u.plan ? planName(u.plan) : "No plan"} onSelect={() => onGo(`/users/${u.id}`)} />
            ))}
          </CommandGroup>
        )}
        {nothing && <p className="px-3 py-8 text-center text-[13px] text-muted-foreground" role="status">{waiting ? "Searching…" : failed ? "The search failed. Try again." : "Nothing found"}</p>}
        {!nothing && failed && !waiting && <p className="px-3 py-2 text-xs text-muted-foreground" role="status">Some results could not be loaded.</p>}
      </CommandList>
    </Command>
  );
}
