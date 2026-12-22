import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { cardClass } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { EntityFormDialog } from "@/core/entity/EntityFormDialog";
import { type FieldDef } from "@/core/entity/types";
import { list, logAdminAction, updateWhere } from "@/core/data/resource";
import { useAdminMutation } from "@/core/data/mutate";
import { keys } from "@/core/data/keys";
import { movePage, type MenuPage } from "./pageOrder";

const nameField: FieldDef[] = [{ name: "name", label: "Name in the menu", type: "text", required: true }];

/** What Shopify customers see in their side menu, and in which order. */
export default function ShopifyMenuPage() {
  const [renaming, setRenaming] = useState<MenuPage | null>(null);
  const [toggling, setToggling] = useState<MenuPage | null>(null);
  const pages = useQuery({
    queryKey: keys.shopifyPages.list(),
    queryFn: () =>
      list<MenuPage>("shopify_page_settings", {
        select: "page_key, name, route, is_visible, sort_order",
        order: [{ column: "sort_order", ascending: true }, { column: "page_key", ascending: true }],
      }),
  });
  const rows = pages.data?.rows ?? [];

  const change = useAdminMutation(
    async ({ page, values }: { page: MenuPage; values: Partial<MenuPage> }) => {
      await updateWhere("shopify_page_settings", { page_key: page.page_key }, values);
      await logAdminAction({ action: "shopify_menu_updated", entityType: "shopify_page_settings", entityId: page.page_key, oldValue: page, newValue: values });
    },
    { invalidate: [keys.shopifyPages.all], successMessage: "Menu updated" },
  );
  const move = useAdminMutation(
    async ({ page, by }: { page: MenuPage; by: -1 | 1 }) => {
      const changes = movePage(rows, page.page_key, by);
      await Promise.all(changes.map((c) => updateWhere("shopify_page_settings", { page_key: c.page_key }, { sort_order: c.sort_order })));
      await logAdminAction({ action: "shopify_menu_reordered", entityType: "shopify_page_settings", entityId: page.page_key, newValue: changes });
    },
    { invalidate: [keys.shopifyPages.all], successMessage: "Menu order updated" },
  );

  const initial = useMemo(() => ({ name: renaming?.name ?? "" }), [renaming]);

  const columns: Column<MenuPage>[] = [
    { id: "name", header: "Page", cell: (r) => <span className="block max-w-[180px] truncate font-medium" title={r.name}>{r.name}</span> },
    { id: "status", header: "In the menu", cell: (r) => (r.is_visible ? <StatusBadge value="Shown" tone="green" /> : <StatusBadge value="Hidden" tone="gray" />) },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      className: "text-right",
      cell: (r) => {
        const i = rows.indexOf(r);
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9" disabled={move.isPending} aria-label={`Actions for ${r.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setRenaming(r)}>Rename</DropdownMenuItem>
              <DropdownMenuItem disabled={i === 0} onClick={() => move.mutate({ page: r, by: -1 })}>Move up</DropdownMenuItem>
              <DropdownMenuItem disabled={i === rows.length - 1} onClick={() => move.mutate({ page: r, by: 1 })}>Move down</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setToggling(r)}>{r.is_visible ? "Hide" : "Show"}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Shopify pages" description="Pages Shopify customers see in their side menu" />
      <section className={cardClass}>
        <DataTable<MenuPage>
          columns={columns}
          rows={rows}
          rowKey={(r) => r.page_key}
          isLoading={pages.isLoading}
          isError={pages.isError}
          onRetry={() => pages.refetch()}
          emptyTitle="No pages"
        />
      </section>
      <EntityFormDialog
        open={!!renaming}
        onOpenChange={(o) => !o && setRenaming(null)}
        title="Rename page"
        fields={nameField}
        initialValues={initial}
        submitting={change.isPending}
        onSubmit={async (v) => {
          const name = String(v.name ?? "").trim();
          if (!renaming || !name) return;
          await change.mutateAsync({ page: renaming, values: { name } }).then(() => setRenaming(null), () => undefined);
        }}
      />
      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.is_visible ? `Hide ${toggling.name}?` : `Show ${toggling?.name ?? "page"}?`}
        description={toggling?.is_visible ? "It leaves the menu of every Shopify customer right away." : "It appears in the menu of every Shopify customer right away."}
        confirmLabel={toggling?.is_visible ? "Hide" : "Show"}
        onConfirm={async () => { if (toggling) await change.mutateAsync({ page: toggling, values: { is_visible: !toggling.is_visible } }); }}
      />
    </div>
  );
}
