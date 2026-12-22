import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { formatCurrency } from "../ebay-orders/order-utils";
import { LoadingRows, Note } from "./Card";
import type { OverviewData } from "./useOverview";

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function Rows({ rows, note }: { rows: { key: string; name: string; image?: string | null; detail: string; sales: number }[]; note?: string }) {
  if (!rows.some((r) => r.sales > 0)) return <Note>Nothing sold in this period</Note>;
  return (
    <>
      <ul className="px-4 pb-2 pt-1">
        {rows.map((r) => (
          <li key={r.key} className="flex h-10 items-center gap-3 text-[13px]">
            {r.image && <img src={r.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-7 w-7 shrink-0 rounded border border-border bg-white object-contain" onError={(e) => { e.currentTarget.hidden = true; }} />}
            <span className="min-w-0 flex-1 truncate" title={r.name}>{r.name}</span>
            <span className="shrink-0 text-xs tabular-nums text-foreground/65">{r.detail}</span>
            <span className="min-w-[4.5rem] shrink-0 text-right font-medium tabular-nums">{formatCurrency(r.sales)}</span>
          </li>
        ))}
      </ul>
      {note && <p className="px-4 pb-3 text-xs text-foreground/65">{note}</p>}
    </>
  );
}

export function Breakdown({ data }: { data: OverviewData | undefined }) {
  const slices = (list: { name: string; orders: number; sales: number }[]) => list.map((s) => ({ key: s.name, name: s.name, detail: count(s.orders, "order"), sales: s.sales }));
  const views = [
    { id: "products", label: "Top products", body: data && <Rows rows={data.products.map((p) => ({ key: p.key, name: p.title, image: p.image, detail: `${p.units.toLocaleString("en-US")} sold`, sales: p.sales }))} /> },
    { id: "places", label: "Locations", body: data && <Rows rows={slices(data.places.places)} note={data.places.unknown ? `${count(data.places.unknown, "order")} without an address` : undefined} /> },
    { id: "sizes", label: "Order size", body: data && <Rows rows={slices(data.sizes)} /> },
  ];
  return (
    <Tabs defaultValue="products" className="min-w-0">
      <TabsList className="h-12 w-full justify-start gap-5 rounded-none bg-transparent p-0 px-4">
        {views.map((v) => (
          <TabsTrigger key={v.id} value={v.id} className="h-12 rounded-none border-b-2 border-transparent bg-transparent px-0 text-[13px] font-medium text-foreground/65 shadow-none hover:text-foreground data-[state=active]:border-blue-600 data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-blue-400">
            {v.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {views.map((v) => (
        <TabsContent key={v.id} value={v.id} className="mt-0">
          {v.body ?? <LoadingRows rows={5} />}
        </TabsContent>
      ))}
    </Tabs>
  );
}
