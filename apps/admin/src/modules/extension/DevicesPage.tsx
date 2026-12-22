import { useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { Button } from "@repo/ui/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@repo/ui/components/ui/sheet";
import { cardClass, linkClass, SearchBox, TabBar } from "@/core/ui/Card";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { DataTable, type Column } from "@/core/ui/DataTable";
import { PageHeader } from "@/core/ui/PageHeader";
import { StateLayout } from "@/core/ui/StateLayout";
import { StatusBadge } from "@/core/ui/StatusBadge";
import { day } from "@/core/format";
import { filterDevices, type Device } from "./devices";
import { DEVICE_LIMIT, useDevice, useDevices, useDisconnectDevice } from "./useExtension";

const PAGE_SIZE = 25;

const DeviceStatus = ({ status }: { status: string }) =>
  status === "active" ? <StatusBadge value="Connected" tone="green" /> : status === "revoked" ? <StatusBadge value="Disconnected" tone="gray" /> : <StatusBadge value={status} />;

const columns: Column<Device>[] = [
  { id: "customer", header: "Customer", cell: (d) => <span className="block max-w-[170px] truncate font-medium sm:max-w-[320px]" title={d.userEmail}>{d.userEmail}</span> },
  { id: "status", header: "Status", cell: (d) => <DeviceStatus status={d.status} /> },
  { id: "version", header: "Version", from: "sm", className: "tabular-nums", cell: (d) => d.extensionVersion || "–" },
  { id: "browser", header: "Browser", from: "lg", cell: (d) => d.browser || "–" },
  { id: "seen", header: "Last used", from: "sm", className: "tabular-nums", cell: (d) => day(d.lastSeenAt) },
];

/** Browsers where a customer has connected the extension. */
export default function DevicesPage() {
  const { data, isLoading, isError, refetch } = useDevices();
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Device | null>(null);
  const all = data?.devices ?? [];
  const rows = filterDevices(all, status, q);
  const count = (s: string) => (data ? filterDevices(all, s, "").length : undefined);

  return (
    <div className="space-y-4">
      <PageHeader title="Extension" description="Where customers use the extension, and how they connect it" />
      <section className={cardClass}>
        <TabBar
          tabs={[{ id: "all", label: "All devices", count: data?.total }, { id: "active", label: "Connected", count: count("active") }, { id: "revoked", label: "Disconnected", count: count("revoked") }]}
          value={status}
          onChange={(s) => { setStatus(s); setPage(1); }}
        >
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search email or version" />
        </TabBar>
        <DataTable<Device>
          columns={columns}
          rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
          rowKey={(d) => d.id}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          onRowClick={setOpen}
          page={page}
          pageSize={PAGE_SIZE}
          total={rows.length}
          onPageChange={setPage}
          emptyTitle={q || status !== "all" ? "No device matches" : "No device connected yet"}
        />
        {data && data.total > DEVICE_LIMIT && (
          <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Showing the {DEVICE_LIMIT} newest of {data.total.toLocaleString("en-US")} devices</p>
        )}
      </section>
      <DeviceSheet device={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function DeviceSheet({ device, onClose }: { device: Device | null; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const detail = useDevice(device?.id ?? null);
  const disconnect = useDisconnectDevice();
  const logs = detail.data?.activityLogs ?? [];
  const facts: [string, React.ReactNode][] = device
    ? [
        ["Status", <DeviceStatus key="s" status={device.status} />],
        ["Version", device.extensionVersion || "–"],
        ["Browser", device.browser || "–"],
        ["Connected", day(device.createdAt)],
        ["Last used", day(device.lastSeenAt)],
        ...(device.revokedAt ? ([["Disconnected", day(device.revokedAt)], ["Reason", device.revokeReason?.replace(/_/g, " ") || "–"]] as [string, React.ReactNode][]) : []),
      ]
    : [];

  return (
    <>
      <Sheet open={!!device} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto text-[13px] sm:max-w-md">
          <SheetHeader className="text-left">
            <SheetTitle className="truncate pr-6 text-base">{device?.userEmail}</SheetTitle>
            <SheetDescription asChild><div>{device && <Link to={`/users/${device.userId}`} className={linkClass}>Open customer</Link>}</div></SheetDescription>
          </SheetHeader>
          <dl className="mt-5 divide-y divide-border border-y border-border">
            {facts.map(([label, value]) => (
              <div key={label} className="flex min-h-10 items-center justify-between gap-4 py-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
          {device?.status === "active" && (
            <Button variant="outline" size="sm" className="mt-4 h-9 text-[13px]" onClick={() => setConfirming(true)}>Disconnect this device</Button>
          )}
          <h3 className="mt-6 text-sm font-semibold">Recent activity</h3>
          <StateLayout isLoading={detail.isLoading} isError={detail.isError} isEmpty={logs.length === 0} onRetry={() => detail.refetch()} emptyTitle="No activity yet">
            <ul className="mt-1 divide-y divide-border">
              {logs.map((l) => (
                <li key={l.id} className="flex min-h-10 items-center justify-between gap-4 py-2">
                  <span className="first-letter:uppercase">{l.event_type.replace(/^extension_/, "").replace(/_/g, " ")}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{format(new Date(l.created_at), "MMM d, HH:mm")}</span>
                </li>
              ))}
            </ul>
          </StateLayout>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Disconnect this device?"
        description="The extension signs out in this browser. The customer can connect it again."
        destructive
        reasonRequired
        confirmLabel="Disconnect"
        onConfirm={async (reason) => {
          if (!device) return;
          await disconnect.mutateAsync({ id: device.id, reason });
          onClose();
        }}
      />
    </>
  );
}
