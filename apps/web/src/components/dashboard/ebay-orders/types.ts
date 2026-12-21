import type { EbayOrderLike } from "@/components/dashboard/order-details/types";

export interface EbayOrder extends EbayOrderLike {
  platform: string | null;
  item_number: string | null;
  item_title: string | null;
  custom_label: string | null;
  quantity: number | null;
  item_image_url: string | null;
  add_fee: number | null;
  deleted_at?: string | null;
}
