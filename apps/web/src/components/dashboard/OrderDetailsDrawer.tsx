import * as React from "react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/ui/sheet";

import { ebayOrderUrl, orderNumber, statusLabel } from "@/components/dashboard/ebay-orders/order-utils";
import { LineItemsSection } from "@/components/dashboard/order-details/sections/LineItemsSection";
import { CustomerSection } from "@/components/dashboard/order-details/sections/CustomerSection";
import { OrderSummarySection } from "@/components/dashboard/order-details/sections/OrderSummarySection";
import { PaymentSection } from "@/components/dashboard/order-details/sections/PaymentSection";
import { ShippingAddressSection } from "@/components/dashboard/order-details/sections/ShippingAddressSection";
import { TimelineSection } from "@/components/dashboard/order-details/sections/TimelineSection";
import type { EbayOrderLike, LineItemLike } from "@/components/dashboard/order-details/types";
import { cn } from "@repo/ui/lib/utils";

export function OrderDetailsDrawer(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: EbayOrderLike | null;
}) {
  const order = props.order;

  const lineItems: LineItemLike[] = Array.isArray(order?.line_items) ? (order!.line_items as any) : [];

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          "w-full overflow-y-auto sm:max-w-md",
          "bg-background",
          "shadow-xl",
          "p-5",
        )}
      >
        <SheetHeader className="space-y-1 pb-4 pr-8 text-left">
          <SheetTitle className="text-base font-semibold tabular-nums">{order ? `Order ${orderNumber(order)}` : "Order"}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-x-2 text-[13px] text-foreground/60">
            <span>{statusLabel(order?.order_status)}</span>
            {order?.sales_record_number ? <span className="tabular-nums">· {order.ebay_order_id}</span> : null}
            {order ? (
              <a href={ebayOrderUrl(order)} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-4">
                View on eBay
              </a>
            ) : null}
          </SheetDescription>
        </SheetHeader>

        {!order ? (
          <div className="py-6 text-sm text-muted-foreground">Select an order to view details.</div>
        ) : (
          <div>
            <OrderSummarySection order={order} />
            <CustomerSection order={order} />
            <ShippingAddressSection order={order} />
            <LineItemsSection lineItems={lineItems} orderId={order.id} />
            <PaymentSection order={order} />
            <TimelineSection order={order} />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
