import { useEffect, useState, type FormEvent } from "react";
import { ImageOff, Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/ui/select";
import { Switch } from "@repo/ui/components/ui/switch";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { num } from "@/core/format";
import { SettingRow } from "@/core/settings/SettingRow";
import { CardHead, cardClass } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { SUPPLIERS } from "../controls";
import { afterAdding, ago, checkerNote, checkerWarning, priceText, readLinks, reasonOf, startsHere, statusOf, stockText, withSwitch, type MustSellProduct, type MustSellSettings, type RefusedLink } from "./must-sell";
import { useChecker } from "./useChecker";
import { useAddLinks, useContinueChecking, useEditProduct, useMustSell, useSetHours, type EditAction } from "./useMustSell";

const supplierName = (key: string) => SUPPLIERS.find((s) => s.key === key)?.label ?? key;
const nameOf = (p: MustSellProduct) => p.title ?? `${supplierName(p.supplier)} ${p.supplier_item_id}`;

/** Supplier products that every seller can list with one click. */
export default function MustSellPage() {
  const { data, dataUpdatedAt, isLoading, isError, isFetching, refetch } = useMustSell();
  const checker = useChecker();
  return (
    <div className="space-y-4">
      <PageHeader title="Must Sell" description="Paste supplier links. Sellers list these products with one click." />
      {data ? (
        <>
          <div role="status" className="empty:hidden">
            {isError && (
              <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]`}>
                <p className="min-w-0 flex-1 basis-60 font-medium text-red-700 dark:text-red-400">This page could not be refreshed. What you see may be old.</p>
                <Button variant="outline" size="sm" className="h-9 text-[13px]" disabled={isFetching} onClick={() => refetch()}>
                  {isFetching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Try again
                </Button>
              </div>
            )}
          </div>
          <CheckerCard checker={checker} settings={withSwitch(data.settings, dataUpdatedAt, checker.state)} readAt={dataUpdatedAt} products={data.products} onSwitched={refetch} />
          <AddCard checker={checker} settings={withSwitch(data.settings, dataUpdatedAt, checker.state)} readAt={dataUpdatedAt} reload={refetch} />
          <ProductsCard settings={data.settings} products={data.products} />
        </>
      ) : (
        <section className={cardClass}>
          <StateLayout isLoading={isLoading} isError={isError} onRetry={() => refetch()}><></></StateLayout>
        </section>
      )}
    </div>
  );
}

type Checker = ReturnType<typeof useChecker>;

interface CheckerCardProps {
  checker: Checker;
  settings: MustSellSettings;
  /** When the list was last read. It is judged by that time, so an old list does not blame the checker. */
  readAt: number;
  products: MustSellProduct[];
  onSwitched: () => unknown;
}

function CheckerCard({ checker: { state, turn }, settings, readAt, products, onSwitched }: CheckerCardProps) {
  const setHours = useSetHours();
  const goOn = useContinueChecking();
  const startedAt = Math.max(state.on ? state.switchedAt ?? 0 : 0, goOn.isSuccess ? goOn.submittedAt : 0);
  const warning = checkerWarning(settings, readAt, products, startedAt);
  const note = checkerNote(state, settings.worker_id);
  const on = state.asked ?? state.on;

  // Once the extension has answered, the server knows it too.
  const switching = state.asked !== null;
  useEffect(() => {
    if (switching) return () => void onSwitched();
  }, [switching, onSwitched]);

  return (
    <section aria-label="Price checks" className={cardClass}>
      {warning && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="min-w-0 flex-1 basis-60 font-medium">{warning}</p>
          {settings.worker_id && settings.pause_code && (
            <Button size="sm" className="h-9 text-[13px]" disabled={goOn.isPending} onClick={() => goOn.mutate()}>
              {goOn.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Continue
            </Button>
          )}
          {startsHere(settings, state) && (
            <Button size="sm" className="h-9 text-[13px]" disabled={switching} onClick={() => turn(true)}>
              {switching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Turn on
            </Button>
          )}
        </div>
      )}
      <SettingRow label="This computer checks prices" hint="One computer at a time. Keep Chrome open." htmlFor="checker">
        <div className="flex items-center gap-2.5 text-[13px]">
          {/* While it waits it is not `disabled`: that would take the keyboard focus away. `turn` ignores a second press. */}
          <Switch
            id="checker" checked={on} disabled={state.extension !== "ready"} aria-disabled={switching} onCheckedChange={turn}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          />
          {on ? "On" : "Off"}
        </div>
        <p role="status" className="mt-1.5 text-xs text-muted-foreground empty:hidden">{note}</p>
      </SettingRow>
      <SettingRow label="Check each product" hint={`Last worked: ${ago(settings.last_worked_at) || "not yet"}`} htmlFor="check-hours">
        <Select value={String(settings.check_hours)} onValueChange={(v) => setHours.mutate(Number(v))} disabled={setHours.isPending}>
          <SelectTrigger id="check-hours" className="h-9 w-40 text-[13px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[6, 12, 24].map((h) => <SelectItem key={h} value={String(h)}>Every {h} hours</SelectItem>)}
          </SelectContent>
        </Select>
      </SettingRow>
    </section>
  );
}

interface AddAnswer {
  text: string;
  /** New products are on the list now. */
  hasNew?: boolean;
  lines: RefusedLink[];
}

interface AddCardProps extends Pick<CheckerCardProps, "checker" | "settings" | "readAt"> {
  reload: ReturnType<typeof useMustSell>["refetch"];
}

function AddCard({ checker: { state, turn }, settings, readAt, reload }: AddCardProps) {
  const add = useAddLinks();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<AddAnswer | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { urls, refused } = readLinks(text);
    if (!urls.length && !refused.length) return setAnswer({ text: "No link found. Paste a product link from Amazon, Walmart or AliExpress.", lines: [] });
    setAnswer(null);
    const saved = urls.length ? await add.mutateAsync(urls).catch(() => null) : { added: 0, existing: [], refused: [] };
    // useAdminMutation shows why.
    if (!saved) return setAnswer({ text: "The links could not be saved. They are still in the box. Press Add again.", lines: [] });
    const lines = [
      ...refused,
      ...saved.refused.map((input) => ({ input, reason: "This link could not be used. Open the product and copy its link again." })),
    ];
    setText("");
    // Another computer may have started since the list was last read, so look again before starting here.
    const fresh = saved.added + saved.existing.length > 0 ? await reload() : null;
    if (fresh?.isSuccess && startsHere(fresh.data.settings, state)) turn(true);
    setAnswer({
      text: [
        saved.added ? `${saved.added} added at the end of the list.` : "Nothing was added.",
        saved.existing.length && `${saved.existing.length} already on the list.`,
        lines.length && `${lines.length} refused:`,
      ].filter(Boolean).join(" "),
      hasNew: saved.added > 0,
      lines,
    });
  };

  return (
    <section aria-label="Add products" className={cardClass}>
      <form onSubmit={submit} className="p-4">
        <label htmlFor="links" className="text-sm font-semibold">Add products</label>
        <p id="links-hint" className="mt-0.5 text-xs text-muted-foreground">Amazon.com, Walmart.com and AliExpress. Paste as many links as you like.</p>
        <Textarea
          id="links" aria-describedby="links-hint" value={text} onChange={(e) => setText(e.target.value)} readOnly={add.isPending} spellCheck={false} rows={4}
          placeholder="https://www.amazon.com/dp/…" className="mt-3 text-base sm:text-[13px]"
        />
        <Button type="submit" size="sm" className="mt-3 h-9 px-5 text-[13px]" disabled={add.isPending || !text.trim()}>
          {add.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add
        </Button>
      </form>
      <div role="status">
        {answer && (
          <div className="border-t border-border px-4 py-3 text-[13px]">
            <p className="font-medium">{answer.text}</p>
            {answer.hasNew && <p className="mt-0.5 text-muted-foreground">{afterAdding(settings, state, readAt)}</p>}
            {answer.lines.length > 0 && (
              <ul className="mt-1 divide-y divide-border">
                {answer.lines.map((l, i) => (
                  <li key={i} className="py-2">
                    <span className="block break-all">{l.input}</span>
                    <span className="block text-xs text-red-700 dark:text-red-400">{l.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Photo({ src }: { src: string | undefined }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
      {src && !broken
        ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={() => setBroken(true)} />
        : <ImageOff aria-hidden className="h-4 w-4 text-neutral-400" />}
    </span>
  );
}

function ProductsCard({ settings, products }: { settings: MustSellSettings; products: MustSellProduct[] }) {
  const edit = useEditProduct(settings);
  const [removing, setRemoving] = useState<MustSellProduct | null>(null);
  const waiting = products.filter((p) => statusOf(p).label === "Needs you").length;

  const status = (p: MustSellProduct) => {
    const { label, tone } = statusOf(p);
    return (
      <>
        <StatusBadge value={label} tone={tone} />
        <p className="whitespace-normal text-xs [overflow-wrap:anywhere] text-muted-foreground empty:hidden">{reasonOf(p)}</p>
      </>
    );
  };

  // On a small screen the other columns move under the name.
  const columns: Column<MustSellProduct>[] = [
    {
      id: "name", header: "Product", cell: (p) => (
        <div className="flex items-center gap-3">
          <Photo key={p.images[0]} src={p.images[0]} />
          <div className="w-[calc(100vw-11.5rem)] whitespace-normal sm:w-[260px] lg:w-[140px] xl:w-[250px]">
            <a href={p.url} target="_blank" rel="noreferrer" title={nameOf(p)} className="line-clamp-2 break-words font-medium hover:underline">{nameOf(p)}</a>
            <p className="hidden text-xs text-muted-foreground lg:block">{supplierName(p.supplier)}</p>
            <div className="text-xs text-muted-foreground lg:hidden">
              <p>{[supplierName(p.supplier), priceText(p), stockText(p)].filter(Boolean).join(" · ")}</p>
              <p>{[ago(p.last_checked_at) && `Checked ${ago(p.last_checked_at)}`, `${num(p.sellers)} ${p.sellers === 1 ? "seller" : "sellers"}`].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="mt-0.5 sm:hidden">{status(p)}</div>
          </div>
        </div>
      ),
    },
    { id: "price", header: "Price", from: "lg", className: "tabular-nums", cell: (p) => <span className="block max-w-[90px] whitespace-normal">{priceText(p)}</span> },
    { id: "stock", header: "Stock", from: "lg", className: "tabular-nums", cell: stockText },
    { id: "checked", header: "Last check", from: "lg", className: "tabular-nums", cell: (p) => ago(p.last_checked_at) || "Not yet" },
    { id: "sellers", header: "Sellers", from: "lg", className: "tabular-nums", cell: (p) => num(p.sellers) },
    { id: "status", header: "Status", from: "sm", cell: (p) => <div className="max-w-[180px] lg:max-w-[120px] xl:max-w-[180px]">{status(p)}</div> },
    { id: "actions", header: <span className="sr-only">Actions</span>, cell: (p) => <Actions product={p} onEdit={(action) => edit.mutate({ id: p.id, action })} onRemove={() => setRemoving(p)} /> },
  ];

  return (
    <section aria-label="Products" className={cardClass}>
      <CardHead title="Products">
        {products.length > 0 && (
          <span className="text-[13px] text-muted-foreground">
            {num(products.length)} in the list{waiting > 0 && <span className="font-medium text-red-700 dark:text-red-400">, {waiting} {waiting === 1 ? "needs" : "need"} you</span>}
          </span>
        )}
      </CardHead>
      <DataTable<MustSellProduct>
        columns={columns} rows={products} rowKey={(p) => p.id}
        emptyTitle="No products yet" emptyDescription="Paste a supplier link above and press Add."
      />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this product?"
        description="Sellers no longer see it. Listings they already made stay on eBay."
        impact={removing ? nameOf(removing) : undefined}
        destructive
        confirmLabel="Remove"
        onConfirm={async () => { if (removing) await edit.mutateAsync({ id: removing.id, action: "remove" }); }}
      />
    </section>
  );
}

function Actions({ product, onEdit, onRemove }: { product: MustSellProduct; onEdit: (action: EditAction) => void; onRemove: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Actions for ${nameOf(product)}`}><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild><a href={product.url} target="_blank" rel="noreferrer">Open link</a></DropdownMenuItem>
        {/* A hidden product is not checked. */}
        <DropdownMenuItem disabled={product.hidden} onClick={() => onEdit("check")}>Check now</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit("top")}>Move to top</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(product.hidden ? "show" : "hide")}>{product.hidden ? "Show" : "Hide"}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-red-700 dark:text-red-400" onClick={onRemove}>Remove</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
