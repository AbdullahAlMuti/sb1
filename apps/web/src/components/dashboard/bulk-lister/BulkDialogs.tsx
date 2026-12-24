import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/ui/dialog";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { readPrice, SKU_LIMIT, TITLE_LIMIT } from "@repo/marketplace-core/bulk-links";
import { primary } from "../listings/ListingDialogs";
import { draftLink, money, nameOf, overridesOf, type BulkItem } from "./bulk-data";

const secondary = "rounded-lg hover:bg-muted hover:text-foreground";

export function RulesDialog({ onClose, onAccept }: { onClose: () => void; onAccept: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Before your first run</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm leading-6 text-foreground/80">
              <p>eBay allows dropshipping from wholesale suppliers. It does not allow listing an item and then buying it from another store or marketplace that ships to your customer. eBay can limit or suspend accounts for this.</p>
              <p>You are responsible for following eBay’s rules.</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-center gap-3 py-1 text-sm">
          <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} />I understand and want to continue
        </label>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" className={secondary} onClick={onClose}>Cancel</Button>
          <Button className={primary} disabled={!agreed} onClick={onAccept}>Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface ItemEdit { title: string | null; price: number | null; sku: string | null; confirmed: boolean; retry: boolean }

export function EditItemDialog({ item, onClose, onSave }: { item: BulkItem; onClose: () => void; onSave: (edit: ItemEdit) => Promise<boolean> }) {
  const typed = overridesOf(item);
  const [title, setTitle] = useState(typed.title ?? "");
  const [price, setPrice] = useState(typed.price ? typed.price.toFixed(2) : "");
  const [sku, setSku] = useState(typed.sku ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);

  const read = readPrice(price);
  const cost = item.supplier_price;
  const loss = read.state === "ok" && cost !== null && read.price <= cost;
  const tooLong = title.trim().length > TITLE_LIMIT;
  const retry = item.status !== "queued";

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSave({ title: title.trim() || null, price: read.state === "ok" ? read.price : null, sku: sku.trim() || null, confirmed: loss && confirmed, retry });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="text-base">Change this product</DialogTitle>
            <DialogDescription className="line-clamp-2 text-[13px]">{nameOf(item)}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="bulk-title" className="text-[13px]">Title on eBay</Label>
            <Input id="bulk-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Empty: use the supplier’s title" aria-invalid={tooLong} aria-describedby="bulk-title-note" />
            <p id="bulk-title-note" className={tooLong ? "text-xs text-red-700 dark:text-red-400" : "text-xs text-foreground/65"}>{title.trim().length} of {TITLE_LIMIT} characters</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="bulk-price" className="text-[13px]">eBay price in US dollars</Label>
              <Input id="bulk-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Empty: use your pricing rules" aria-invalid={read.state === "unclear"} aria-describedby="bulk-price-note" />
              <p id="bulk-price-note" className={read.state === "unclear" ? "text-xs text-red-700 dark:text-red-400" : "text-xs text-foreground/65"}>
                {read.state === "unclear" ? "Type a price such as 1299.00" : cost !== null ? `The supplier’s price was ${money(cost)}` : "Products with variations keep your pricing rules"}
              </p>
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="bulk-sku" className="text-[13px]">SKU</Label>
              <Input id="bulk-sku" value={sku} maxLength={SKU_LIMIT} onChange={(e) => setSku(e.target.value)} placeholder="Empty: we make one" />
            </div>
          </div>
          {loss && (
            <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-amber-500/10 px-3 py-2.5 text-[13px]">
              <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} />This price is not above the cost. List it anyway.
            </label>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className={secondary} onClick={onClose}>Cancel</Button>
            <Button type="submit" className={primary} disabled={saving || tooLong || read.state === "unclear" || (loss && !confirmed)}>{saving ? "Saving…" : retry ? "Save and try again" : "Save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CheckOnEbayDialog({ item, busy, onClose, onAnswer }: { item: BulkItem; busy: boolean; onClose: () => void; onAnswer: (onEbay: boolean) => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Is this draft on eBay?</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm leading-6 text-foreground/80">
              <p className="line-clamp-2 font-medium text-foreground">{nameOf(item)}</p>
              <p>We lost contact while eBay was saving it. Look in your eBay drafts, then tell us what you see. This stops the same product from being listed twice.</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <Button asChild variant="outline" className={secondary}>
          <a href={draftLink(item)} target="_blank" rel="noreferrer">Open {item.ebay_draft_id ? "the draft" : "my eBay drafts"}<ExternalLink className="ml-2 h-4 w-4" /></a>
        </Button>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" className={secondary} disabled={busy} onClick={() => onAnswer(false)}>It’s not there, try again</Button>
          <Button className={primary} disabled={busy} onClick={() => onAnswer(true)}>It’s there</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
