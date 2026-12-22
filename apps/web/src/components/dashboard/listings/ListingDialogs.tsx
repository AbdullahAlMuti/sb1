import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@repo/api-client/supabase/client";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@repo/ui/components/ui/alert-dialog";
import { Button } from "@repo/ui/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/ui/dialog";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import type { ListingRow } from "./listings-data";

export const primary = "rounded-lg bg-foreground text-background hover:bg-foreground/85";
const secondary = "rounded-lg hover:bg-muted hover:text-foreground";

export function EditSkuDialog({ listing, userId, onClose, onSaved }: { listing: ListingRow; userId: string; onClose: () => void; onSaved: () => void }) {
  const [sku, setSku] = useState(listing.sku ?? "");
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { data, error } = await supabase.from("listings").update({ sku: sku.trim() || null }).eq("id", listing.id).eq("user_id", userId).select("id").maybeSingle();
    setSaving(false);
    if (error || !data) {
      console.error("Couldn't save the SKU", error);
      toast.error("The SKU couldn’t be saved. Try again.");
      return;
    }
    toast.success("SKU saved");
    onSaved();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="text-base">Edit SKU</DialogTitle>
            <DialogDescription className="text-[13px]">This changes the SKU in SellerSuit only. The listing on eBay keeps the SKU it has.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="listing-sku" className="truncate text-[13px]">{listing.title || "SKU"}</Label>
            <Input id="listing-sku" value={sku} maxLength={100} onChange={(e) => setSku(e.target.value)} />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className={secondary} onClick={onClose}>Cancel</Button>
            <Button type="submit" className={primary} disabled={saving || sku.trim() === (listing.sku ?? "")}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteListingsDialog({ count, title, onClose, onConfirm }: { count: number; title?: string | null; onClose: () => void; onConfirm: () => void }) {
  const one = count === 1;
  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{one ? "Delete this listing?" : `Delete ${count.toLocaleString("en-US")} listings?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {one && title && <span className="mb-2 block truncate font-medium text-foreground">{title}</span>}
            This removes {one ? "it" : "them"} from SellerSuit. Anything on eBay stays there. You can’t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={secondary}>Cancel</AlertDialogCancel>
          <AlertDialogAction className="rounded-lg bg-red-700 text-white hover:bg-red-800" onClick={onConfirm}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const FIELDS = [
  { key: "title", label: "Product title", placeholder: "", required: true, full: true },
  { key: "amazon_asin", label: "ASIN", placeholder: "B07121HL8M", required: true },
  { key: "sku", label: "SKU", placeholder: "" },
  { key: "amazon_url", label: "Supplier link", placeholder: "https://www.amazon.com/dp/…", type: "url", full: true },
  { key: "amazon_price", label: "Supplier price ($)", placeholder: "0.00", type: "number" },
  { key: "ebay_price", label: "eBay price ($)", placeholder: "0.00", type: "number" },
  { key: "ebay_item_id", label: "eBay item number", placeholder: "Leave empty if it isn’t on eBay yet", full: true },
] as { key: string; label: string; placeholder: string; type?: string; required?: boolean; full?: boolean }[];

export function CreateListingDialog({ userId, credits, onClose, onCreated }: { userId: string; credits: number; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const text = (key: string) => form[key]?.trim() || null;
  const price = (key: string) => (text(key) ? Math.round(Number(text(key)) * 100) / 100 : null);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from("listings").insert({
      user_id: userId,
      title: text("title"),
      sku: text("sku"),
      amazon_asin: text("amazon_asin"),
      amazon_url: text("amazon_url"),
      amazon_price: price("amazon_price"),
      ebay_price: price("ebay_price"),
      ebay_item_id: text("ebay_item_id"),
      // Nothing is live on eBay without an item number.
      status: text("ebay_item_id") ? "active" : "draft",
    });
    setSaving(false);
    if (error) {
      console.error("Couldn't add the listing", error);
      toast.error(/INSUFFICIENT_CREDITS|not have enough credits/i.test(error.message) ? "You don’t have enough credits to add a listing." : "The listing couldn’t be added. Try again.");
      return;
    }
    toast.success("Listing added");
    onCreated();
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <form onSubmit={create} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="text-base">Add a listing by hand</DialogTitle>
            <DialogDescription className="text-[13px]">Keeps track of a product in SellerSuit. It doesn’t create anything on eBay. Uses 1 credit.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {FIELDS.map((f) => (
              <div key={f.key} className={f.full ? "col-span-2 grid gap-1.5" : "grid gap-1.5"}>
                <Label htmlFor={`new-${f.key}`} className="text-[13px]">{f.label}{f.required && <span className="font-normal text-foreground/65"> (required)</span>}</Label>
                <Input
                  id={`new-${f.key}`}
                  type={f.type ?? "text"}
                  {...(f.type === "number" ? { min: 0, max: 1_000_000, step: "0.01" } : {})}
                  required={f.required}
                  placeholder={f.placeholder}
                  value={form[f.key] ?? ""}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          {credits < 1 && <p role="alert" className="text-[13px] text-red-700 dark:text-red-400">You need at least 1 credit to add a listing.</p>}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className={secondary} onClick={onClose}>Cancel</Button>
            <Button type="submit" className={primary} disabled={saving || credits < 1}>{saving ? "Adding…" : "Add listing"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
