import { type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { StateLayout } from "./StateLayout";

export interface Column<T> {
  /** Stable id; also the sort key when `sortable`. */
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  /** Leave the column out below this screen width. */
  from?: "sm" | "lg";
}

export interface SortState {
  column: string;
  ascending: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;

  // Controlled server-side sort.
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;

  // Controlled server-side pagination.
  page?: number;
  pageSize?: number;
  total?: number | null;
  onPageChange?: (page: number) => void;

  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

const hidden = { sm: "hidden sm:block", lg: "hidden lg:block" };
const rowClass = "col-span-full grid grid-cols-subgrid items-center border-border px-4";

/**
 * The single table primitive: server-controlled sort + pagination and built-in
 * loading/error/empty states. Columns are as wide as their content and the free
 * space is shared equally between them.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading,
  isError,
  onRetry,
  onRowClick,
  sort,
  onSortChange,
  page,
  pageSize,
  total,
  onPageChange,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: DataTableProps<T>) {
  const totalPages = page && pageSize && total != null ? Math.max(1, Math.ceil(total / pageSize)) : null;
  const base = columns.filter((c) => !c.from).length;
  const sm = columns.filter((c) => c.from !== "lg").length;
  const vars = { "--c": base, "--c-sm": sm, "--c-lg": columns.length } as CSSProperties;

  if (isLoading || isError || rows.length === 0) {
    return (
      <StateLayout
        isLoading={isLoading}
        isError={isError}
        isEmpty={!isLoading && !isError}
        onRetry={onRetry}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
        emptyAction={emptyAction}
      >
        <></>
      </StateLayout>
    );
  }

  return (
    <>
      <div className="relative overflow-x-auto">
        <div
          role="table"
          style={vars}
          className="grid min-w-full justify-between gap-x-5 text-[13px] [grid-template-columns:repeat(var(--c),auto)] sm:[grid-template-columns:repeat(var(--c-sm),auto)] lg:[grid-template-columns:repeat(var(--c-lg),auto)]"
        >
          <div role="row" className={cn(rowClass, "min-h-10 text-xs font-medium text-muted-foreground")}>
            {columns.map((col) => {
              const active = sort?.column === col.id;
              const Icon = active ? (sort!.ascending ? ArrowUp : ArrowDown) : ArrowUpDown;
              return (
                <div
                  key={col.id}
                  role="columnheader"
                  aria-sort={active ? (sort!.ascending ? "ascending" : "descending") : undefined}
                  className={cn("whitespace-nowrap", col.className, col.from && hidden[col.from])}
                >
                  {col.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange({ column: col.id, ascending: active ? !sort!.ascending : true })}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      {col.header}
                      <Icon className={cn("h-3 w-3", !active && "opacity-50")} />
                    </button>
                  ) : (
                    col.header
                  )}
                </div>
              );
            })}
          </div>
          {rows.map((row) => (
            <div
              key={rowKey(row)}
              role="row"
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(rowClass, "min-h-[52px] border-t py-1.5 hover:bg-muted/50", onRowClick && "cursor-pointer")}
            >
              {columns.map((col) => (
                <div key={col.id} role="cell" className={cn("whitespace-nowrap", col.className, col.from && hidden[col.from])}>
                  {col.cell(row)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {totalPages != null && totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-[13px] text-muted-foreground">
          <span className="tabular-nums">
            {(page! - 1) * pageSize! + 1}–{Math.min(page! * pageSize!, total!)} of {total!.toLocaleString("en-US")}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Previous page" onClick={() => onPageChange?.(page! - 1)} disabled={page! <= 1}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Next page" onClick={() => onPageChange?.(page! + 1)} disabled={page! >= totalPages}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
