import * as React from "react";

import { SectionShell } from "@/components/dashboard/order-details/SectionShell";
import { formatMoney } from "@/components/dashboard/order-details/formatters";
import { SHOW_NET_EARNINGS } from "@/components/dashboard/ebay-orders/order-utils";
import type { EbayOrderLike } from "@/components/dashboard/order-details/types";

function Row(props: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-foreground/60">{props.label}</span>
      <span className={props.strong ? "text-[13px] font-semibold tabular-nums" : "text-[13px] font-medium tabular-nums"}>
        {props.value}
      </span>
    </div>
  );
}

export function PaymentSection(props: { order: EbayOrderLike }) {
  const o = props.order;
  const c = o.currency || "USD";
  return (
    <SectionShell title="Payment">
      <div className="">
        <div className="space-y-1">
          <Row label="Subtotal" value={formatMoney(o.subtotal, c)} />
          <Row label="Transaction" value={formatMoney(o.total_amount, c)} />
          <Row label="Shipping cost" value={formatMoney(o.shipping_cost, c)} />
          {SHOW_NET_EARNINGS && <Row label="Net earnings" value={formatMoney(o.add_fee, c)} strong />}
          

        </div>
      </div>
    </SectionShell>
  );
}
