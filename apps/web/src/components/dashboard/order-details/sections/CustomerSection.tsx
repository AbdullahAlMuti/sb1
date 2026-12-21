import * as React from "react";
import { Mail, User } from "lucide-react";

import { Button } from "@repo/ui/components/ui/button";
import { SectionShell } from "@/components/dashboard/order-details/SectionShell";
import { WhatsAppLogo } from "@/components/dashboard/order-details/WhatsAppLogo";
import { normalizeWhatsAppPhone } from "@/components/dashboard/order-details/formatters";
import type { EbayOrderLike } from "@/components/dashboard/order-details/types";
import { buildWhatsAppLink } from "@repo/utils/whatsapp";
import { cn } from "@repo/ui/lib/utils";

export function CustomerSection(props: { order: EbayOrderLike }) {
  const o = props.order;
  const ship = (o.shipping_address || {}) as any;
  const shippingPhoneRaw = typeof ship?.phone === "string" ? ship.phone : "";
  const shippingPhoneDigits = normalizeWhatsAppPhone(shippingPhoneRaw);

  const whatsappHref = shippingPhoneDigits
    ? buildWhatsAppLink({
        phone_number: shippingPhoneDigits,
       message: `Hi ${ship?.name || o.buyer_name || ""}. Regarding order ${(o as any).sales_record_number || o.ebay_order_id}.`,
      })
    : null;

  return (
    <SectionShell title="Customer">
      <div className="grid grid-cols-1 gap-1.5">
        <div className="">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <User className="h-4 w-4 text-foreground/60" />
            <span className="truncate">{o.buyer_name || ship?.name || o.buyer_username || "—"}</span>
          </div>
          {o.buyer_username ? (
            <div className="mt-0.5 truncate text-xs text-foreground/60">@{o.buyer_username}</div>
          ) : null}
        </div>

        <div className="">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <Mail className="h-4 w-4 text-foreground/60" />
            {o.buyer_email ? (
              <a href={`mailto:${o.buyer_email}`} className="truncate text-primary hover:underline">
                {o.buyer_email}
              </a>
            ) : (
              <span className="text-foreground/60">—</span>
            )}
          </div>
        </div>

        <div className="">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13px] font-medium">
                {/* Requested: WhatsApp icon instead of phone icon */}
                <WhatsAppLogo className="h-4 w-4 text-foreground/60" />
                {shippingPhoneRaw ? (
                  <a href={`tel:${shippingPhoneDigits || shippingPhoneRaw}`} className="truncate text-primary hover:underline">
                    {shippingPhoneRaw}
                  </a>
                ) : (
                  <span className="text-foreground/60">—</span>
                )}
              </div>
              {!whatsappHref && shippingPhoneRaw ? (
                <div className="mt-0.5 text-xs text-foreground/60">Needs country code for WhatsApp.</div>
              ) : null}
            </div>

            <Button
              type="button"
              size="icon"
              disabled={!whatsappHref}
              aria-label="Chat on WhatsApp"
              className={cn("h-7 w-7 rounded-md bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90", !whatsappHref && "opacity-60")}
              asChild={Boolean(whatsappHref)}
            >
              {whatsappHref ? (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                  <WhatsAppLogo className="h-4 w-4" />
                </a>
              ) : (
                <span>
                  <WhatsAppLogo className="h-4 w-4" />
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>
    </SectionShell>
  );
}
