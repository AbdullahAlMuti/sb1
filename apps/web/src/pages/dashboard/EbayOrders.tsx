import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@repo/auth/hooks/useAuth";
import { useExtensionStatus } from "@/hooks/useExtensionStatus";
import { supabase } from "@repo/api-client/supabase/client";
import { Button } from "@repo/ui/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/ui/alert-dialog";
import { ChevronLeft, ChevronRight, ChevronsUpDown, Download, ExternalLink, Eye, EyeOff, RefreshCw, Search, X } from "lucide-react";
import { format, startOfDay, endOfDay, formatDistanceToNow, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subWeeks, subMonths, subYears } from "date-fns";
import { toast } from "sonner";
import { cn } from "@repo/ui/lib/utils";
import { DateRange } from "react-day-picker";
import { OrderDetailsDrawer } from "@/components/dashboard/OrderDetailsDrawer";
import { OrdersMetrics } from "@/components/dashboard/ebay-orders/OrdersMetrics";
import { OrdersTable } from "@/components/dashboard/ebay-orders/OrdersTable";
import { PeriodPicker } from "@/components/dashboard/ebay-orders/PeriodPicker";
import { useOrderMetrics } from "@/components/dashboard/ebay-orders/useOrderMetrics";
import { ebayOrderUrl, isKnownStatus, isRealOrder, maskBuyer, statusLabel } from "@/components/dashboard/ebay-orders/order-utils";
import type { EbayOrder } from "@/components/dashboard/ebay-orders/types";

const PAGE_SIZES = [25, 50, 100];
const HIDE_BUYERS_KEY = "ss-orders-hide-buyers";

const listOrders = async (body: Record<string, unknown>) => {
  const call = () => supabase.functions.invoke("ebay-orders", { method: "POST", body: { op: "list", ...body } });
  let result = await call();
  // One retry for network drops and server hiccups; 4xx answers are final.
  const status = (result.error as any)?.context?.status;
  if (result.error && (status === undefined || status >= 500)) {
    await new Promise((r) => setTimeout(r, 800));
    result = await call();
  }
  if (Array.isArray(result.data?.orders)) result.data.orders = result.data.orders.filter(isRealOrder);
  return result;
};

type PeriodPreset = "all" | "last90days" | "today" | "yesterday" | "thisweek" | "lastweek" | "thismonth" | "lastmonth" | "thisyear" | "lastyear" | "custom" | (string & {});

interface SyncStatus {
  lastSync: Date | null;
  isActive: boolean;
  orderCount: number | null;
}

export default function EbayOrders() {
  const { user, session } = useAuth();
  const extensionStatus = useExtensionStatus();

  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [currentPage, setCurrentPage] = useState(1);
  const [periodReady, setPeriodReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [metricsKey, setMetricsKey] = useState(0);
  const [hideBuyers, setHideBuyers] = useState(() => localStorage.getItem(HIDE_BUYERS_KEY) === "1");
  const latestRequest = useRef(0);

  // Search sent from the header: look through every order, not just one month.
  const location = useLocation();
  const headerSearch = (location.state as { search?: string } | null)?.search;
  const navigate = useNavigate();
  const openedBySearch = useRef(Boolean(headerSearch));
  useEffect(() => {
    if (!headerSearch) return;
    openedBySearch.current = true;
    setSearchInput(headerSearch);
    setSearchQuery(headerSearch);
    setStatusFilter("all");
    setPeriodPreset("all");
    setCurrentPage(1);
    // Used once: a reload should open the page normally.
    navigate(location.pathname, { replace: true, state: null });
  }, [headerSearch, location.pathname, navigate]);

  const [totalOrders, setTotalOrders] = useState(0);
  const [orders, setOrders] = useState<EbayOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    lastSync: null,
    isActive: false,
    orderCount: null,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>(() => `month:${format(new Date(), "yyyy-MM")}`);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    const now = new Date();
    return { from: startOfMonth(now), to: endOfMonth(now) };
  });
  const [newOrderIds, setNewOrderIds] = useState<Set<string>>(new Set());

  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([]);

  // UI-only state: mark an order as "processing" after clicking "Order Now".
  const [processingOrderIds, setProcessingOrderIds] = useState<Set<string>>(new Set());
  const [updatedOrderIds, setUpdatedOrderIds] = useState<Set<string>>(new Set());

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<EbayOrder | null>(null);
  // Generate options for the last 12 months
  const monthOptions = useMemo(() => {
    const options = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = subMonths(now, i);
      options.push({
        value: `month:${format(d, "yyyy-MM")}`,
        label: format(d, "MMMM yyyy"),
      });
    }
    return options;
  }, []);

  // Open on the most recent month that has orders, not on an empty current month.
  useEffect(() => {
    if (!user?.id) return;
    let stale = false;
    (async () => {
      try {
        const newest = async (column: "order_date" | "synced_at") => {
          const { data } = await (supabase as any)
            .from("ebay_orders")
            .select(column)
            .eq("user_id", user.id)
            .is("deleted_at", null)
            .not(column, "is", null)
            .order(column, { ascending: false })
            .limit(1);
          return data?.[0]?.[column] ? new Date(data[0][column]) : null;
        };
        const [latest, lastSync] = await Promise.all([newest("order_date"), newest("synced_at")]);
        if (!stale && lastSync) setSyncStatus((prev) => ({ ...prev, lastSync }));
        if (!stale && !openedBySearch.current && latest && latest < startOfMonth(new Date())) {
          setPeriodPreset(`month:${format(latest, "yyyy-MM")}`);
          setDateRange({ from: startOfMonth(latest), to: endOfMonth(latest) });
        }
      } catch (e) {
        console.error("Couldn't find the latest order month", e);
      } finally {
        if (!stale) setPeriodReady(true);
      }
    })();
    return () => { stale = true; };
  }, [user?.id]);

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      if (next === searchQuery) return;
      setCurrentPage(1);
      setSearchQuery(next);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, searchQuery]);

  const { metrics, isLoading: metricsLoading, failed: metricsFailed } = useOrderMetrics(user?.id, dateRange, periodReady, metricsKey);

  // Helper function to get date range based on period preset
  const getDateRangeFromPreset = (preset: PeriodPreset): DateRange | undefined => {
    const now = new Date();
    switch (preset) {
      case "all":
        return undefined;
      case "last90days":
        return { from: startOfDay(subDays(now, 90)), to: endOfDay(now) };
      case "today":
        return { from: startOfDay(now), to: endOfDay(now) };
      case "yesterday":
        const yesterday = subDays(now, 1);
        return { from: startOfDay(yesterday), to: endOfDay(yesterday) };
      case "thisweek":
        return { from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) };
      case "lastweek":
        const prevWeek = subWeeks(now, 1);
        return { from: startOfWeek(prevWeek, { weekStartsOn: 1 }), to: endOfWeek(prevWeek, { weekStartsOn: 1 }) };
      case "thismonth":
        return { from: startOfMonth(now), to: endOfMonth(now) };
      case "lastmonth":
        const prevMonth = subMonths(now, 1);
        return { from: startOfMonth(prevMonth), to: endOfMonth(prevMonth) };
      case "thisyear":
        return { from: startOfYear(now), to: endOfYear(now) };
      case "lastyear":
        const prevYear = subYears(now, 1);
        return { from: startOfYear(prevYear), to: endOfYear(prevYear) };
      case "custom":
        return dateRange;
      default:
        // Handle month:YYYY-MM format
        if (preset.startsWith("month:")) {
          const [_, dateStr] = preset.split(":");
          const [year, month] = dateStr.split("-").map(Number);
          const date = new Date(year, month - 1, 1);
          if (!isNaN(date.getTime())) {
            return { from: startOfMonth(date), to: endOfMonth(date) };
          }
        }
        return undefined;
    }
  };

  // Update date range when period preset changes
  useEffect(() => {
    if (periodPreset !== "custom") {
      const newRange = getDateRangeFromPreset(periodPreset);
      setDateRange(newRange);
      setCurrentPage(1);
    }
  }, [periodPreset]);

  // Listen for Amazon Fulfillment Completion
  // Removed handleOrderCompletion effect (Amazon Fulfillment)

  // Get display label for period preset
  const getPeriodLabel = (preset: PeriodPreset): string => {
    switch (preset) {
      case "all": return "All time";
      case "last90days": return "Last 90 days";
      case "today": return "Today";
      case "yesterday": return "Yesterday";
      case "thisweek": return "This week";
      case "lastweek": return "Last week";
      case "thismonth": return "This month";
      case "lastmonth": return "Last month";
      case "thisyear": return "This year";
      case "lastyear": return "Last year";
      case "custom":
        return dateRange?.from
          ? `${format(dateRange.from, "MMM d, yyyy")} – ${format(dateRange.to ?? dateRange.from, "MMM d, yyyy")}`
          : "Custom range";
      default:
        if (preset.startsWith("month:")) {
          const [_, dateStr] = preset.split(":");
          const [year, month] = dateStr.split("-").map(Number);
          const date = new Date(year, month - 1, 1);
          if (!isNaN(date.getTime())) {
            return format(date, "MMMM yyyy");
          }
        }
        return "Select period";
    }
  };

  // Open eBay Seller Hub orders page to trigger sync
  const triggerExtensionSync = () => {
    setSyncStatus(prev => ({ ...prev, isActive: true }));
    window.open('https://www.ebay.com/sh/ord', '_blank');
    toast.info("eBay Seller Hub opened", {
      description: "Orders will sync automatically. You'll see updates here in real-time.",
      duration: 5000,
    });

    // Reset sync status after timeout if no realtime update
    setTimeout(() => {
      setSyncStatus(prev => {
        if (prev.isActive) {
          return { ...prev, isActive: false };
        }
        return prev;
      });
    }, 120000); // 2 minute timeout
  };

  const fetchOrders = useCallback(async (silent = false) => {
    // Avoid firing the query before the auth session is fully hydrated.
    // (This can happen briefly during redirects and would result in a 401/RLS error.)
    if (!user?.id || !session?.access_token || !periodReady) return;

    const request = ++latestRequest.current;
    if (!silent) setIsLoading(true);

    try {
      const { data, error } = await listOrders({
        page: currentPage,
        limit: pageSize,
        search: searchQuery || undefined,
        status: statusFilter || "all",
        dateFrom: dateRange?.from ? dateRange.from.toISOString() : undefined,
        dateTo: dateRange?.to ? dateRange.to.toISOString() : undefined,
      });
      // A newer search or filter has already been sent; ignore this answer.
      if (request !== latestRequest.current) return;
      if (error) throw error;

      const orders = (data?.orders as EbayOrder[]) || [];
      const total = Number(data?.total || 0);
      setOrders(orders);
      setTotalOrders(total);
      setLoadError(null);
      setCurrentPage((p) => Math.min(p, Math.max(1, Math.ceil(total / pageSize))));
      // Derive last sync time from the most recently synced order in this batch
      const syncDates = orders
        .map(o => o.synced_at ? new Date(o.synced_at) : null)
        .filter(Boolean) as Date[];
      if (syncDates.length > 0) {
        const latestSync = new Date(Math.max(...syncDates.map(d => d.getTime())));
        setSyncStatus(prev => ({ ...prev, lastSync: prev.lastSync && prev.lastSync > latestSync ? prev.lastSync : latestSync }));
      }
    } catch (error: any) {
      if (request !== latestRequest.current) return;
      console.error("Error fetching eBay orders:", error);
      let msg = "Check your connection and try again.";
      // supabase-js hides the real reason in error.context (the Response).
      try {
        const body = await error?.context?.json?.();
        if (body?.error && typeof body.error === "string") msg = body.error;
      } catch {
        /* keep generic message */
      }
      if (!silent) {
        // Rows from the previous filter would be misleading under the new one.
        setOrders([]);
        setTotalOrders(0);
        setLoadError(msg);
      }
    } finally {
      if (request === latestRequest.current) setIsLoading(false);
    }
  }, [user?.id, session?.access_token, periodReady, currentPage, pageSize, searchQuery, statusFilter, dateRange]);

  const refresh = () => {
    fetchOrders();
    setMetricsKey((k) => k + 1);
  };

  // Initial fetch
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // 📡 Realtime Part 1: Global INSERT listener (Lighter load)
  useEffect(() => {
    if (!user?.id) return;

    const channel = (supabase as any)
      .channel('ebay-orders-insert')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'ebay_orders',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          const newOrder = payload.new as EbayOrder;
          if (newOrder.deleted_at) return;

          const matchesSearch = !searchQuery || [
            newOrder.ebay_order_id,
            newOrder.buyer_name,
            newOrder.item_title,
            newOrder.custom_label,
          ].some(f => f?.toLowerCase().includes(searchQuery.toLowerCase()));

          if (matchesSearch) {
            setOrders(prev => {
              if (prev.find(o => o.id === newOrder.id)) return prev;
              return [newOrder, ...prev].slice(0, pageSize);
            });
            setTotalOrders(t => t + 1);
            setNewOrderIds(prev => new Set([...prev, newOrder.id]));
            setTimeout(() => {
              setNewOrderIds(prev => {
                const n = new Set(prev);
                n.delete(newOrder.id);
                return n;
              });
            }, 5000);
          }

          setMetricsKey((k) => k + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, searchQuery, pageSize]);

  // 📡 Realtime Part 2: Dynamic UPDATE listener (Targeted logic)
  useEffect(() => {
    if (!user?.id || processingOrderIds.size === 0) return;

    // Create a targeted channel for each processing order to minimize broadcast overhead
    const channels = Array.from(processingOrderIds).map(orderId => {
      const orderDbId = orders.find(o => o.id === orderId || o.ebay_order_id === orderId)?.id;
      if (!orderDbId) return null;

      return (supabase as any)
        .channel(`order-update-${orderDbId}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'ebay_orders',
            filter: `id=eq.${orderDbId}`,
          },
          (payload: any) => {
            const updatedOrder = payload.new as EbayOrder;

            // Visual feedback
            setUpdatedOrderIds(prev => new Set([...prev, updatedOrder.id]));
            setTimeout(() => {
              setUpdatedOrderIds(prev => {
                const n = new Set(prev);
                n.delete(updatedOrder.id);
                return n;
              });
            }, 3000);

            setOrders(prev => prev.map(o => o.id === updatedOrder.id ? { ...o, ...updatedOrder } : o));

            // Logic to remove from "processing" once we have profit/earnings
            if (updatedOrder.add_fee !== null) {
              setProcessingOrderIds(prev => {
                const next = new Set(prev);
                next.delete(updatedOrder.ebay_order_id);
                next.delete(updatedOrder.id);
                return next;
              });
            }

            setMetricsKey((k) => k + 1);
          }
        )
        .subscribe();
    }).filter(Boolean);

    return () => {
      channels.forEach(ch => supabase.removeChannel(ch));
    };
  }, [user?.id, processingOrderIds, orders]);

  // Orders are already filtered server-side (search/status/date) for the current page.
  const filteredOrders = orders;

  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalOrders / pageSize)), [totalOrders, pageSize]);

  const isAllVisibleSelected = useMemo(() => {
    if (filteredOrders.length === 0) return false;
    return filteredOrders.every((o) => selectedOrderIds.has(o.id));
  }, [filteredOrders, selectedOrderIds]);

  const isSomeVisibleSelected = useMemo(() => {
    if (filteredOrders.length === 0) return false;
    return filteredOrders.some((o) => selectedOrderIds.has(o.id)) && !isAllVisibleSelected;
  }, [filteredOrders, selectedOrderIds, isAllVisibleSelected]);

  const toggleSelectAllVisible = (checked: boolean) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        for (const o of filteredOrders) next.add(o.id);
      } else {
        for (const o of filteredOrders) next.delete(o.id);
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string, checked: boolean) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const openDeleteConfirm = (ids: string[]) => {
    setPendingDeleteIds(ids);
    setConfirmDeleteOpen(true);
  };

  const performDelete = async (ids: string[]) => {
    if (!user?.id || !session?.access_token) return;

    // Optimistic UI removal
    setOrders((prev) => prev.filter((o) => !ids.includes(o.id)));
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });

    try {
      const { data, error } = await supabase.functions.invoke("ebay-orders", {
        method: "POST",
        body: { op: "delete", ids },
      });
      if (error) throw error;

      const deletedCount = Number(data?.deletedCount || 0);
      toast.success(`Deleted ${deletedCount} order${deletedCount === 1 ? "" : "s"}`);
    } catch (e) {
      console.error("Failed to delete orders", e);
      toast.error("Failed to delete orders");
    } finally {
      fetchOrders(true);
      setMetricsKey((k) => k + 1);
    }
  };

  const handleOrderProcessing = (order: EbayOrder) => {
    // Open eBay order details page directly (works even without extension content script listening)
    const url = ebayOrderUrl(order);

    // Check if extension is installed to avoid double-opening tabs
    const isExtensionInstalled = (window as any).__SELLERSUIT_EXTENSION_INSTALLED__;

    if (isExtensionInstalled) {
      // Send message to extension to handle it (background script)
      window.postMessage({ type: 'OPEN_BACKGROUND_TAB', url }, window.location.origin);
    } else {
      // Fallback: Open locally if extension is not present
      window.open(url, '_blank');
    }

    // UI fallback: mark as processing locally
    if (isExtensionInstalled) setProcessingOrderIds((prev) => new Set([...prev, order.id]));

    toast.success("Opening the order on eBay", {
      description: isExtensionInstalled
        ? "Its net earnings will appear here once the extension has read them."
        : "Install the SellerSuit extension to sync net earnings.",
      duration: 3000
    });
  };

  // Removed handleOrderFulfillment (Amazon Fulfillment)

  const exportToCSV = async () => {
    let ordersToExport = filteredOrders;

    // If they specifically selected a subset (and not 'Select All'), export only those
    if (selectedOrderIds.size > 0 && !isAllVisibleSelected) {
      ordersToExport = filteredOrders.filter(o => selectedOrderIds.has(o.id));
    } else {
      // Otherwise, fetch ALL orders from the database using pagination
      toast.loading("Fetching all orders for export (this may take a few seconds)...", { id: "export-csv" });
      try {
        let allFetchedOrders: EbayOrder[] = [];
        let page = 1;
        let hasMore = true;
        
        while (hasMore) {
          const { data, error } = await listOrders({
            page,
            limit: 100, // Edge function enforces max 100 per request
            search: searchQuery || undefined,
            status: "all", // Force "all" to include cancelled orders as requested
            dateFrom: dateRange?.from ? dateRange.from.toISOString() : undefined,
            dateTo: dateRange?.to ? dateRange.to.toISOString() : undefined,
          });
          
          if (error) throw error;
          
          const batch = data?.orders || [];
          allFetchedOrders = [...allFetchedOrders, ...batch];
          
          if (page * 100 >= (data?.total || 0)) {
            hasMore = false;
          } else {
            page++;
          }
          
          // Safety escape hatch to prevent infinite loops (max 50,000 orders)
          if (page > 500) hasMore = false;
        }
        
        ordersToExport = allFetchedOrders;
        toast.success(`Fetched ${ordersToExport.length} orders for export`, { id: "export-csv" });
      } catch (err) {
        console.error("Export fetch error:", err);
        toast.error("Failed to fetch all orders. Exporting visible instead.", { id: "export-csv" });
      }
    }

    if (ordersToExport.length === 0) {
      toast.error("No orders to export");
      return;
    }

    const headers = ["Order ID", "Buyer Name", "Buyer Email", "Phone Number", "Order Date", "Status", "Total", "Currency"];
    const rows = ordersToExport.map((order) => {
      // Extract phone number from shipping_address object or JSON string
      let phone = "";
      try {
        const address = typeof order.shipping_address === 'string' 
          ? JSON.parse(order.shipping_address) 
          : order.shipping_address;
          
        if (address) {
          phone = address.phone || address.phoneNumber || address.Phone || address.PrimaryPhone?.Phone || address.primaryPhone?.phoneNumber || "";
        }
      } catch (e) {
        // Ignore parse errors if shipping_address is invalid
      }

      return [
        order.ebay_order_id,
        // Wrap strings in quotes to avoid CSV delimiter issues with commas
        `"${(order.buyer_name || "").replace(/"/g, '""')}"`,
        `"${(order.buyer_email || "").replace(/"/g, '""')}"`,
        `"${(phone || "").replace(/"/g, '""')}"`,
        order.order_date ? format(new Date(order.order_date), "yyyy-MM-dd") : "",
        order.order_status || "",
        order.total_amount?.toString() || "",
        order.currency || "USD",
      ];
    });

    const csvContent = [headers, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ebay-orders-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${ordersToExport.length} orders successfully`);
  };

  const visibleOrders = useMemo(() => (hideBuyers ? orders.map(maskBuyer) : orders), [orders, hideBuyers]);
  const drawerOrder = selectedOrder && hideBuyers ? maskBuyer(selectedOrder) : selectedOrder;

  const tabs = useMemo(() => {
    const found = metrics?.statusCounts ?? [];
    const list = [{ value: "all", label: "All", count: metrics?.rowCount ?? null as number | null }];
    for (const s of found.filter((f) => isKnownStatus(f.status))) list.push({ value: s.status, label: statusLabel(s.status), count: s.count });
    if (statusFilter !== "all" && !found.some((s) => s.status === statusFilter)) {
      list.push({ value: statusFilter, label: statusLabel(statusFilter), count: 0 });
    }
    return list;
  }, [metrics, statusFilter]);

  // The server still counts the rows isRealOrder drops; the filter counts don't.
  const shownTotal = (!searchQuery && !metricsLoading && tabs.find((t) => t.value === statusFilter)?.count) || totalOrders;
  const firstShown = totalOrders === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastShown = Math.min(currentPage * pageSize, shownTotal);
  const outline = "h-8 gap-2 rounded-full bg-card px-3 shadow-none text-[13px] font-medium hover:bg-muted hover:text-foreground";

  return (
    // Edge to edge: cancels the padding EbayLayout puts around every page.
    <div className="-m-4 min-h-[calc(100vh-4rem)] bg-card sm:-m-5 lg:-m-6">
      <header className="flex items-center justify-between gap-3 px-4 pb-1 pt-4 sm:px-7">
        <div className="min-w-0 md:flex md:items-baseline md:gap-3">
          <h1 className="font-[inherit] text-base font-semibold leading-6">Orders</h1>
          <p className="truncate text-xs text-foreground/60" title={!extensionStatus.isChecking && !extensionStatus.isInstalled ? "Connect the SellerSuit extension to sync new orders" : undefined}>
            {syncStatus.isActive
              ? "Waiting for eBay Seller Hub to sync…"
              : syncStatus.lastSync
                ? Date.now() - syncStatus.lastSync.getTime() < 86_400_000
                  ? `Synced from eBay ${formatDistanceToNow(syncStatus.lastSync, { addSuffix: true })}`
                  : `Last synced ${format(syncStatus.lastSync, "MMM d, yyyy")}`
                : "Your eBay sales in one place"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" className={outline} onClick={exportToCSV} aria-label="Export to CSV">
            <Download className="h-4 w-4 text-foreground/60" />
            <span className="hidden lg:inline">Export</span>
          </Button>
          <Button variant="outline" size="sm" className={outline} onClick={triggerExtensionSync}>
            <ExternalLink className="h-4 w-4 text-foreground/60" />
            <span><span className="hidden sm:inline">Open </span>Seller Hub</span>
          </Button>
        </div>
      </header>

      <OrdersMetrics
        period={
          <PeriodPicker
            value={periodPreset}
            label={getPeriodLabel(periodPreset)}
            range={dateRange}
            months={monthOptions}
            onPreset={(v) => {
              setPeriodPreset(v);
              setCurrentPage(1);
            }}
            onCustom={(r) => {
              setPeriodPreset("custom");
              setDateRange({ from: startOfDay(r.from), to: endOfDay(r.to) });
              setCurrentPage(1);
            }}
          />
        }
        metrics={metrics} isLoading={metricsLoading} failed={metricsFailed} onRetry={() => setMetricsKey((k) => k + 1)} />

      <section aria-label="Orders">
        <div className="px-4 pb-2.5 pt-2">
          <div className="flex h-10 items-center gap-1 rounded-full border border-border bg-card pl-1.5 pr-1.5 focus-within:border-foreground/40">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Filter by status" className="flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium hover:bg-muted">
                  {tabs.find((t) => t.value === statusFilter)?.label ?? "All"}
                  <ChevronsUpDown className="h-3.5 w-3.5 text-foreground/60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 rounded-lg">
                <DropdownMenuRadioGroup value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setCurrentPage(1); }}>
                  {tabs.map((tab) => (
                    <DropdownMenuRadioItem key={tab.value} value={tab.value} className="text-[13px] focus:bg-muted focus:text-foreground">
                      {tab.label}
                      {!searchQuery && tab.count !== null && <span className="ml-auto tabular-nums text-foreground/55">{tab.count.toLocaleString("en-US")}</span>}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/45" />
              <input
                id="orders-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by eBay order ID or buyer"
                aria-label="Search orders by eBay order ID or buyer"
                className="h-9 w-full bg-transparent pl-8 outline-none pr-8 text-base placeholder:text-foreground/50 sm:text-[13px] [&::-webkit-search-cancel-button]:hidden"
              />
              {searchInput && (
                <button type="button" aria-label="Clear search" onClick={() => setSearchInput("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground/50 hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 rounded-full text-foreground/60 hover:bg-muted hover:text-foreground"
              aria-pressed={hideBuyers}
              aria-label={hideBuyers ? "Show buyer details" : "Hide buyer details"}
              title={hideBuyers ? "Show buyer details" : "Hide buyer details"}
              onClick={() => {
                localStorage.setItem(HIDE_BUYERS_KEY, hideBuyers ? "0" : "1");
                setHideBuyers(!hideBuyers);
              }}
            >
              {hideBuyers ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 rounded-full text-foreground/60 hover:bg-muted hover:text-foreground" aria-label="Refresh" title="Refresh" onClick={refresh} disabled={isLoading}>
              <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
            </Button>
          </div>
        </div>

        <OrdersTable
          orders={visibleOrders}
          isLoading={isLoading}
          error={loadError}
          isFiltered={periodPreset !== "all" || statusFilter !== "all" || searchQuery !== ""}
          selectedIds={selectedOrderIds}
          newIds={newOrderIds}
          updatedIds={updatedOrderIds}
          syncingIds={processingOrderIds}
          allSelected={isAllVisibleSelected}
          someSelected={isSomeVisibleSelected}
          onToggleAll={toggleSelectAllVisible}
          onToggle={toggleSelectOne}
          onOpen={(order) => {
            setSelectedOrder(orders.find((o) => o.id === order.id) ?? null);
            setDetailsOpen(true);
          }}
          onSyncEarnings={handleOrderProcessing}
          onDelete={(id) => openDeleteConfirm([id])}
          onRetry={refresh}
          onClearFilters={() => {
            setSearchInput("");
            setSearchQuery("");
            setStatusFilter("all");
            setPeriodPreset("all");
            setCurrentPage(1);
          }}
        />

        {totalOrders > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-[13px] sm:px-6 text-foreground/60">
            <label className="hidden items-center gap-2 sm:flex">
              Rows
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="h-8 rounded-md border border-border bg-card px-1.5 text-foreground"
              >
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <span className="tabular-nums">
              {firstShown.toLocaleString("en-US")}–{lastShown.toLocaleString("en-US")} of {shownTotal.toLocaleString("en-US")}
            </span>
            <div className="flex gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8 rounded-md hover:bg-muted hover:text-foreground" aria-label="Previous page" disabled={currentPage <= 1 || isLoading} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="icon" className="h-8 w-8 rounded-md hover:bg-muted hover:text-foreground" aria-label="Next page" disabled={currentPage >= totalPages || isLoading} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </section>

      {selectedOrderIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-lg bg-foreground p-1.5 pl-4 text-[13px] text-background shadow-lg">
          <span className="mr-2 font-medium tabular-nums">{selectedOrderIds.size} selected</span>
          <button type="button" className="rounded-md px-3 py-1.5 font-medium hover:bg-background/15" onClick={() => openDeleteConfirm(Array.from(selectedOrderIds))}>Delete</button>
          <button type="button" className="rounded-md px-3 py-1.5 hover:bg-background/15" onClick={() => setSelectedOrderIds(new Set())}>Clear</button>
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete orders?</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete <span className="font-medium">{pendingDeleteIds.length}</span> order
              {pendingDeleteIds.length === 1 ? "" : "s"}. You can’t undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const ids = [...pendingDeleteIds];
                setConfirmDeleteOpen(false);
                setPendingDeleteIds([]);
                performDelete(ids);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      <OrderDetailsDrawer
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setSelectedOrder(null);
        }}
        order={drawerOrder}
      />
    </div>
  );
}
