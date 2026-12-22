import { lazy, Suspense, useState } from "react";
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { useAuth } from "@repo/auth/hooks/useAuth";
import type { StoreDesign, StoreDesignFormValues } from "@repo/types";
import { cardClass } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { get, list } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { useStoreDesigns } from "@/platforms/shopify/hooks/useStoreDesigns";

const DesignForm = lazy(() => import("@/platforms/shopify/StoreDesignFormDrawer"));

type Row = Pick<
  StoreDesign,
  "id" | "title" | "category" | "thumbnail_image" | "price" | "is_free" | "access_level" | "status" | "is_visible" | "demo_url"
>;

const PAGE_SIZE = 25;
const ACCESS: Record<string, string> = { free: "Everyone", starter: "Starter", growth: "Pro", agency: "Agency", enterprise: "Agency" };

const designsQuery = (page: number) => queryOptions({
  queryKey: keys.storeDesigns.list({ page }),
  queryFn: () =>
    list<Row>("store_designs", {
      select: "id, title, category, thumbnail_image, price, is_free, access_level, status, is_visible, demo_url",
      order: [{ column: "sort_order", ascending: true }, { column: "id", ascending: true }],
      page,
      pageSize: PAGE_SIZE,
      withCount: true,
    }),
});

function DesignStatus({ row }: { row: Row }) {
  if (row.status !== "published") return <StatusBadge value={row.status} tone="gray" />;
  return row.is_visible ? <StatusBadge value="Shown" tone="green" /> : <StatusBadge value="Hidden" tone="gray" />;
}

/** The store designs Shopify customers can pick from. */
export default function ShopifyDesignsPage() {
  const { user } = useAuth();
  const me = user?.id ?? "";
  const queryClient = useQueryClient();
  const actions = useStoreDesigns();
  const [page, setPage] = useState(1);
  /** `null` is a new design. */
  const [editing, setEditing] = useState<StoreDesign | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const designs = useQuery({ ...designsQuery(page), placeholderData: keepPreviousData });

  const run = async (work: Promise<unknown>) => {
    await work;
    await queryClient.invalidateQueries({ queryKey: keys.storeDesigns.all });
  };

  const open = async (row: Row) => {
    try {
      const full = await get<StoreDesign>("store_designs", row.id);
      if (!full) throw new Error();
      setEditing(full);
    } catch {
      toast.error("This design could not be opened. Try again.");
    }
  };

  const save = async (values: StoreDesignFormValues, publish?: boolean) => {
    const next = publish ? { ...values, status: "published" as const } : values;
    const saved = editing ? await actions.updateDesign(editing.id, next, me, editing) : await actions.createDesign(next, me);
    if (!saved) return;
    setEditing(undefined);
    await run(Promise.resolve());
  };

  const columns: Column<Row>[] = [
    {
      id: "design",
      header: "Design",
      cell: (r) => (
        <button type="button" onClick={() => void open(r)} className="flex items-center gap-3 text-left hover:underline">
          {r.thumbnail_image
            ? <img src={r.thumbnail_image} alt="" loading="lazy" className="h-9 w-12 shrink-0 rounded border border-border object-cover" />
            : <span className="h-9 w-12 shrink-0 rounded border border-border bg-muted" />}
          <span className="block max-w-[140px] truncate font-medium sm:max-w-[260px]" title={r.title}>{r.title}</span>
        </button>
      ),
    },
    { id: "category", header: "Category", from: "lg", cell: (r) => r.category || "–" },
    { id: "price", header: "Price", from: "sm", className: "text-right tabular-nums", cell: (r) => (r.is_free ? "Free" : `$${r.price}`) },
    { id: "access", header: "Who can use it", from: "sm", cell: (r) => ACCESS[r.access_level] ?? r.access_level },
    { id: "status", header: "Status", cell: (r) => <DesignStatus row={r} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`Actions for ${r.title}`}><MoreHorizontal className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => void open(r)}>Edit</DropdownMenuItem>
            {r.demo_url && <DropdownMenuItem asChild><a href={r.demo_url} target="_blank" rel="noreferrer">Open demo</a></DropdownMenuItem>}
            {r.status === "published"
              ? <DropdownMenuItem onClick={() => void run(actions.toggleVisibility(r.id, r.is_visible, me))}>{r.is_visible ? "Hide from customers" : "Show to customers"}</DropdownMenuItem>
              : <DropdownMenuItem onClick={() => void run(actions.publishDesign(r.id, me, r as StoreDesign))}>Publish</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-red-700 dark:text-red-400" onClick={() => setDeleting(r)}>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Store designs"
        description="Designs Shopify customers can pick from"
        actions={<Button size="sm" className="h-9 text-[13px]" onClick={() => setEditing(null)}>Add design</Button>}
      />
      <section className={cardClass}>
        <DataTable<Row>
          columns={columns}
          rows={designs.data?.rows ?? []}
          rowKey={(r) => r.id}
          isLoading={designs.isLoading}
          isError={designs.isError}
          onRetry={() => designs.refetch()}
          page={page}
          pageSize={PAGE_SIZE}
          total={designs.data?.count}
          onPageChange={setPage}
          emptyTitle="No designs yet"
        />
      </section>
      {editing !== undefined && (
        <Suspense fallback={null}>
          <DesignForm isOpen onClose={() => setEditing(undefined)} design={editing} onSave={save} onUploadImage={actions.uploadImage} isSaving={actions.isSaving} />
        </Suspense>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.title ?? "design"}?`}
        description="The design is removed for good. To keep it but take it away from customers, hide it instead."
        destructive
        confirmLabel="Delete"
        onConfirm={async () => { if (deleting) await run(actions.deleteDesign(deleting.id, me, deleting as StoreDesign)); }}
      />
    </div>
  );
}
