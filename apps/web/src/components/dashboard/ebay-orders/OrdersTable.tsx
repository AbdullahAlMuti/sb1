import { useState, type CSSProperties } from "react";
import { Copy, ExternalLink, MoreHorizontal, Package, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { cn } from "@repo/ui/lib/utils";
import { SHOW_NET_EARNINGS, ebayOrderUrl, formatCurrency, formatDay, orderNumber, orderTitle, statusLabel } from "./order-utils";
import type { EbayOrder } from "./types";

const box = "rounded-[4px] border-foreground/30 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background data-[state=indeterminate]:border-foreground data-[state=indeterminate]:bg-foreground data-[state=indeterminate]:text-background [&_svg]:h-3 [&_svg]:w-3";
const menuItem = "gap-2 text-[13px] focus:bg-muted focus:text-foreground";

/** `plain` drops the grey background; a cancelled order still stands out. */
export function Status({ status, plain }: { status: string | null; plain?: boolean }) {
  return (
    <span title={status || undefined} className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium", statusLabel(status) === "Cancelled" ? "bg-orange-200 text-orange-950 dark:bg-orange-900/60 dark:text-orange-100" : cn("text-foreground/80", !plain && "bg-foreground/[0.06]"))}>
      <span className={cn("h-1.5 w-1.5 rounded-full", /paid$/i.test(statusLabel(status)) ? "bg-emerald-600 dark:bg-emerald-400" : statusLabel(status) === "Shipped" ? "bg-blue-600 dark:bg-blue-400" : "bg-current")} />
      {statusLabel(status)}
    </span>
  );
}

function Thumb({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/50">
      {src && !broken ? (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <Package className="h-4 w-4 text-foreground/35" />
      )}
    </span>
  );
}

export interface OrdersTableProps {
  orders: EbayOrder[];
  isLoading: boolean;
  error: string | null;
  isFiltered: boolean;
  selectedIds: Set<string>;
  newIds: Set<string>;
  updatedIds: Set<string>;
  syncingIds: Set<string>;
  allSelected: boolean;
  someSelected: boolean;
  onToggleAll: (checked: boolean) => void;
  onToggle: (id: string, checked: boolean) => void;
  onOpen: (order: EbayOrder) => void;
  onSyncEarnings: (order: EbayOrder) => void;
  onDelete: (id: string) => void;
  onRetry: () => void;
  onClearFilters: () => void;
}

export function OrdersTable(props: OrdersTableProps) {
  const { orders, isLoading, error } = props;

  if (error && orders.length === 0) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <div className="text-sm font-medium">Orders couldn’t be loaded</div>
        <div className="max-w-sm text-sm text-foreground/60">{error}</div>
        <Button variant="outline" size="sm" className="rounded-md hover:bg-muted hover:text-foreground" onClick={props.onRetry}>Try again</Button>
      </div>
    );
  }

  if (isLoading && orders.length === 0) {
    return (
      <div aria-busy="true" aria-label="Loading orders" className="divide-y divide-border sm:px-2">
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} className="flex h-9 items-center gap-6 px-4">
            <Skeleton className="h-3.5 w-12" />
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="hidden h-3.5 w-28 md:block" />
            <Skeleton className="h-3.5 flex-1" />
          </div>
        ))}
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
        <div className="text-sm font-medium">{props.isFiltered ? "No orders match these filters" : "No orders yet"}</div>
        <div className="text-sm text-foreground/60">
          {props.isFiltered ? "Try another period, status or search." : "Sync from eBay to bring in your orders."}
        </div>
        {props.isFiltered && (
          <Button variant="outline" size="sm" className="mt-2 rounded-md hover:bg-muted hover:text-foreground" onClick={props.onClearFilters}>Show all orders</Button>
        )}
      </div>
    );
  }

  const earnings = (order: EbayOrder) => {
    if (order.add_fee !== null) return formatCurrency(order.add_fee, order.currency || "USD");
    if (props.syncingIds.has(order.id)) {
      return <span className="inline-flex items-center gap-1.5 text-foreground/60"><RefreshCw className="h-3 w-3 animate-spin" />Syncing</span>;
    }
    return (
      <button
        type="button"
        className="text-foreground/60 underline decoration-foreground/25 underline-offset-4 hover:text-foreground"
        title="Opens the order on eBay so the extension can read its earnings"
        onClick={(e) => { e.stopPropagation(); props.onSyncEarnings(order); }}
      >
        Get
      </button>
    );
  };

  const menu = (order: EbayOrder) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-md text-foreground/60 hover:bg-muted hover:text-foreground" aria-label={`Actions for order ${order.ebay_order_id}`}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-lg">
        <DropdownMenuItem className={menuItem} asChild>
          <a href={ebayOrderUrl(order)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" />View on eBay</a>
        </DropdownMenuItem>
        <DropdownMenuItem
          className={menuItem}
          onSelect={() => {
            navigator.clipboard.writeText(order.ebay_order_id).then(
              () => toast.success("eBay order ID copied"),
              () => toast.error("Couldn’t copy the order ID"),
            );
          }}
        >
          <Copy className="h-4 w-4" />Copy eBay order ID
        </DropdownMenuItem>
        {SHOW_NET_EARNINGS && (
          <DropdownMenuItem className={menuItem} onSelect={() => props.onSyncEarnings(order)}>
            <RefreshCw className="h-4 w-4" />Sync earnings
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={cn(menuItem, "text-destructive focus:text-destructive")} onSelect={() => props.onDelete(order.id)}>
          <Trash2 className="h-4 w-4" />Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Photos only when eBay sent some for this page; a column of blank boxes says nothing.
  const showPhotos = orders.some((o) => o.item_image_url);
  const total = (order: EbayOrder) =>
    typeof order.total_amount === "number" ? formatCurrency(order.total_amount, order.currency || "USD") : "—";
  const tint = (order: EbayOrder) =>
    cn((props.newIds.has(order.id) || props.updatedIds.has(order.id)) && "bg-emerald-500/10", props.selectedIds.has(order.id) && "bg-foreground/[0.04]");
  const thisYear = new Date().getFullYear();
  const needsYear = orders.some((o) => o.order_date && new Date(o.order_date).getFullYear() !== thisYear);
  const extraItems = (order: EbayOrder) => (Array.isArray(order.line_items) ? Math.max(0, order.line_items.length - 1) : 0);
  // Columns fit their content with the same 24px between them. Once Item can show a full
  // 80-character title (table wider than 1244px), --gap shares the rest out evenly.
  const longestStatus = Math.max(4, ...orders.map((o) => statusLabel(o.order_status).length));
  const width = (px: number, gaps = 1) => ({ width: `calc(${px}px + ${gaps} * var(--gap))` });
  const tableStyle = { "--gap": "max(0px, (100cqw - 1244px) / 7)" } as CSSProperties;
  const statusPad = { paddingLeft: "calc(12px + var(--gap))" };
  const th = "h-8 whitespace-nowrap px-3 text-left text-xs font-medium text-foreground/70";
  const td = "h-9 whitespace-nowrap px-3";

  return (
    <div className={cn("transition-opacity", isLoading && "opacity-50")} aria-busy={isLoading}>
      {/* Phones and small tablets */}
      <ul className="divide-y divide-border md:hidden">
        {orders.map((order) => (
          <li key={order.id} className={cn("flex items-start gap-3 px-4 py-3 transition-colors duration-500 sm:px-6", tint(order))}>
            {showPhotos && <Thumb src={order.item_image_url} />}
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => props.onOpen(order)}>
              <span className="mb-0.5 block text-xs font-medium tabular-nums text-foreground/70">{orderNumber(order)}</span>
              <span className="line-clamp-2 text-sm font-medium leading-snug">{orderTitle(order)}</span>
              <span className="mt-1 block truncate text-xs text-foreground/60">{formatDay(order.order_date)} · {order.buyer_name || "—"}</span>
              <span className="mt-2 block"><Status status={order.order_status} /></span>
            </button>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-sm font-semibold tabular-nums">{total(order)}</span>
              {menu(order)}
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden px-4 md:block">
        <div className="[container-type:inline-size]">
        <table className="w-full table-fixed text-[13px]" style={tableStyle}>
          <thead>
            <tr className="[&>th]:bg-foreground/[0.04]">
              <th className="w-[38px] rounded-l-lg pl-3 text-left">
                <Checkbox className={cn(box, "align-middle")} checked={props.allSelected ? true : props.someSelected ? "indeterminate" : false} onCheckedChange={(v) => props.onToggleAll(Boolean(v))} aria-label="Select all orders on this page" />
              </th>
              <th className={th} style={width(66)}>Order</th>
              <th className={th} style={width(needsYear ? 106 : 70)}>Date</th>
              <th className={cn(th, "hidden xl:table-cell")} style={width(164)}>Buyer</th>
              <th className={cn(th, "w-[84px] text-right")}>Total</th>
              <th className={th} style={{ ...width(Math.round(56 + longestStatus * 6.6), 2), ...statusPad }}>Status</th>
              <th className={cn(th, "hidden xl:table-cell")} style={width(72)}>Ship by</th>
              <th className={th}>Item</th>
              <th className={cn(th, "text-right")} style={width(48)}>Qty</th>
              {SHOW_NET_EARNINGS && <th className={cn(th, "hidden w-[108px] text-right xl:table-cell")} title="After eBay fees, read from eBay by the extension">Net earnings</th>}
              <th className="w-11 rounded-r-lg"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.map((order) => (
              <tr key={order.id} className={cn("cursor-pointer transition-colors duration-300 hover:bg-foreground/[0.03]", tint(order))} onClick={() => props.onOpen(order)}>
                <td className="pl-3" onClick={(e) => e.stopPropagation()}>
                  <Checkbox className={cn(box, "align-middle")} checked={props.selectedIds.has(order.id)} onCheckedChange={(v) => props.onToggle(order.id, Boolean(v))} aria-label={`Select order ${order.ebay_order_id}`} />
                </td>
                <td className={cn(td, "truncate font-semibold tabular-nums")} title={`eBay order ID ${order.ebay_order_id}`}>{orderNumber(order)}</td>
                <td className={cn(td, "tabular-nums text-foreground/75")}>{formatDay(order.order_date, needsYear ? "MMM d, yyyy" : "MMM d")}</td>
                <td className={cn(td, "hidden truncate text-foreground/75 xl:table-cell")} title={order.buyer_name || undefined}>{order.buyer_name || "—"}</td>
                <td className={cn(td, "text-right tabular-nums")}>{total(order)}</td>
                <td className={td} style={statusPad}><Status status={order.order_status} /></td>
                <td className={cn(td, "hidden tabular-nums text-foreground/75 xl:table-cell")}>{formatDay(order.ship_by_date, "MMM d")}</td>
                <td className={td}>
                  <div className="flex items-center gap-1.5">
                    <button type="button" className="min-w-0 truncate text-left" title={orderTitle(order)}>{orderTitle(order)}</button>
                    {extraItems(order) > 0 && <span className="shrink-0 text-xs text-foreground/60">+{extraItems(order)} more</span>}
                  </div>
                </td>
                <td className={cn(td, "text-right tabular-nums text-foreground/75")}>{order.quantity ?? 1}</td>
                {SHOW_NET_EARNINGS && <td className={cn(td, "hidden text-right tabular-nums xl:table-cell")}>{earnings(order)}</td>}
                <td className="pr-2 text-right" onClick={(e) => e.stopPropagation()}>{menu(order)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
