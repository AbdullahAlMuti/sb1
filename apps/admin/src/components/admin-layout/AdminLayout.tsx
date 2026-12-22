import { Suspense, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { preloadPages } from "@/app/routes";
import { AdminNav } from "./AdminNav";

function PageLoading() {
  return (
    <div className="space-y-4" role="status" aria-busy="true">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function AdminLayout() {
  // Fetch the other pages once this one is up, so a menu click never waits for code.
  useEffect(() => {
    const t = setTimeout(preloadPages, 1500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen bg-muted/40 text-[13px] text-foreground md:pl-52">
      <AdminNav />
      <main className="w-full min-w-0 px-4 pb-10 pt-5 sm:px-6">
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
