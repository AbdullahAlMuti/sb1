import { Skeleton } from "@repo/ui/components/ui/skeleton";

/** The dashboard's outline, shown while the account and plan are being checked. */
export function DashboardLoading() {
  return (
    <div role="status" aria-label="Loading your dashboard" className="min-h-screen bg-background">
      <div className="fixed inset-y-0 left-0 hidden w-[244px] space-y-3 border-r border-border bg-card p-4 lg:block">
        <Skeleton className="mb-8 h-8 w-32" />
        {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-7 w-full" />)}
      </div>
      <div className="lg:ml-[244px]">
        <div className="h-16 border-b border-border" />
        <div className="space-y-4 p-4 sm:p-5 lg:p-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-[400px] w-full rounded-xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="hidden h-64 rounded-xl lg:block" />
          </div>
        </div>
      </div>
    </div>
  );
}
