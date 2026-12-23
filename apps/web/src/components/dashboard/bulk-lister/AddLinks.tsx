import { useRef, useState, type DragEvent } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { cn } from "@repo/ui/lib/utils";
import { readCsv, readPaste, readPrice, settle, SKU_LIMIT, TITLE_LIMIT, type BulkRow, type CheckedRow } from "@repo/marketplace-core/bulk-links";
import { cardClass } from "../overview/Card";
import { primary } from "../listings/ListingDialogs";
import { count, SAMPLE_CSV, saveFile, supplierName, WAITING_LIMIT } from "./bulk-data";
import { LongList, outline, Row, Tabs } from "./BulkParts";
import type { Draft, Source } from "./useBulkLister";

const MAX_ROWS = 1000;

export function AddLinks({ onRows }: { onRows: (rows: BulkRow[], source: Source) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const run = async (rows: BulkRow[], source: Source) => {
    if (!rows.length) return void toast.error(source === "csv" ? "This file has no links in it." : "Paste at least one link first.");
    if (rows.length > MAX_ROWS) return void toast.error(`Add up to ${MAX_ROWS} links at a time. This has ${rows.length.toLocaleString("en-US")}.`);
    setBusy(true);
    const ok = await onRows(rows, source);
    setBusy(false);
    if (ok && source === "paste") setText("");
  };
  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return void toast.error("Save the Excel file as CSV first, then upload it.");
    if (f.size > 2_000_000) return void toast.error("This file is too big for a list of links.");
    await run(readCsv(await f.text()), "csv");
  };
  const drop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return; // dropped text goes into the box by itself
    e.preventDefault();
    setOver(false);
    void readFile(e.dataTransfer.files[0]);
  };

  return (
    <section aria-labelledby="bulk-add" className={cn(cardClass, over && "ring-2 ring-blue-600")}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={drop}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-4">
        <h2 id="bulk-add" className="font-[inherit] text-sm font-semibold">Add product links</h2>
        <p className="text-xs text-foreground/65">Amazon.com, Walmart.com and AliExpress</p>
      </div>
      <div className="p-4 pt-3">
        <textarea
          value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="Product links"
          placeholder={"Paste links here, one per line\nhttps://www.amazon.com/dp/…"}
          className="block h-40 w-full resize-y rounded-lg border border-border bg-background p-3 font-mono text-base leading-6 outline-none placeholder:text-foreground/50 focus:border-foreground/40 sm:text-[13px]"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button variant="outline" size="sm" className={outline} disabled={busy} onClick={() => file.current?.click()}><Upload className="h-4 w-4 text-foreground/60" />Upload CSV</Button>
            <input ref={file} type="file" accept=".csv,.txt,.tsv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void readFile(f); }} />
            <button type="button" className="text-[13px] text-foreground/75 underline underline-offset-4 hover:text-foreground" onClick={() => saveFile(SAMPLE_CSV, "bulk-lister-example.csv")}>Get an example file</button>
          </div>
          <Button size="sm" className={cn("h-9 px-4 text-[13px]", primary)} disabled={busy || !text.trim()} onClick={() => run(readPaste(text), "paste")}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? "Checking…" : "Check links"}
          </Button>
        </div>
      </div>
    </section>
  );
}

function Fix({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const price = draft.rawPrice !== undefined;
  const [value, setValue] = useState(price ? "" : draft.title ?? "");
  const read = readPrice(value);
  const save = () => {
    if (price && read.state !== "ok") return void toast.error("Type a price such as 1299.00");
    if (!price && value.trim().length > TITLE_LIMIT) return void toast.error(`The title is ${value.trim().length} characters. eBay allows ${TITLE_LIMIT}.`);
    onChange({ ...draft, ...settle(price ? { ...draft, price: read.state === "ok" ? read.price : undefined, rawPrice: undefined } : { ...draft, title: value.trim() || undefined }) });
  };
  return (
    <form className="flex min-w-0 gap-1.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode={price ? "decimal" : "text"} placeholder={price ? "0.00" : undefined} aria-label={price ? "Price in US dollars" : "Shorter title"} className={cn("h-8 text-base sm:text-[13px]", price ? "w-24" : "w-56 max-w-full")} />
      <Button type="submit" size="sm" variant="outline" className={cn(outline, "h-8 px-2.5")}>Save</Button>
    </form>
  );
}

export function CheckedLinks({ drafts, waiting, busy, action, blocked, onChange, onRemove, onGo }: {
  drafts: Draft[]; waiting: number; busy: boolean; action: (n: number) => string; blocked: string | null;
  onChange: (d: Draft) => void; onRemove: (keys: string[]) => void; onGo: (ready: Draft[]) => void;
}) {
  const [tab, setTab] = useState<"all" | CheckedRow["state"]>("all");
  const of = (state: CheckedRow["state"]) => drafts.filter((d) => d.state === state);
  const ready = of("ready"), fix = of("fix"), bad = of("bad");
  const now = ready.slice(0, Math.max(0, WAITING_LIMIT - waiting));
  const shown = tab === "all" ? drafts : of(tab);
  return (
    <section aria-label="Checked links" className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="font-[inherit] text-sm font-semibold">{ready.length} of {count(drafts.length, "link")} {ready.length === 1 ? "is" : "are"} ready</h2>
          {now.length < ready.length && <p className="text-xs leading-5 text-foreground/75">{WAITING_LIMIT} products can wait at a time. The other {ready.length - now.length} stay here for later.</p>}
          {blocked && <p className="text-xs leading-5 text-foreground/75">{blocked}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className={outline} disabled={busy} onClick={() => onRemove(drafts.map((d) => d.key))}>Clear</Button>
          <Button size="sm" className={cn("h-9 px-4 text-[13px]", primary)} disabled={busy || !now.length || !!blocked} onClick={() => onGo(now)}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{action(now.length)}</Button>
        </div>
      </div>
      <Tabs<"all" | CheckedRow["state"]> label="Filter links" value={tab} onChange={setTab} tabs={[
        { value: "all", label: "All", count: drafts.length }, { value: "ready", label: "Ready", count: ready.length },
        { value: "fix", label: "Needs a fix", count: fix.length }, { value: "bad", label: "Can’t be listed", count: bad.length },
      ]} />
      <LongList key={tab} items={shown} empty="Nothing here." render={(d) => (
        <Row
          key={d.key} supplier={d.supplier} title={d.title || (d.supplierItemId ? `${supplierName(d.supplier)} product ${d.supplierItemId}` : d.input)}
          sub={[d.url?.replace(/^https:\/\/(www\.)?/, ""), d.price && `$${d.price.toFixed(2)}`, d.sku && `SKU ${d.sku.slice(0, SKU_LIMIT)}`].filter(Boolean).join(" · ") || "Not a product link"}
          tone={d.state === "ready" ? "good" : d.state === "fix" ? "warn" : "bad"} status={d.state === "ready" ? "Ready" : d.state === "fix" ? "Needs a fix" : "Can’t be listed"} reason={d.reason}
        >
          {d.state === "fix" && <Fix key={d.reason} draft={d} onChange={onChange} />}
          <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-[13px] hover:bg-muted hover:text-foreground" onClick={() => onRemove([d.key])}>Remove</Button>
        </Row>
      )} />
    </section>
  );
}
