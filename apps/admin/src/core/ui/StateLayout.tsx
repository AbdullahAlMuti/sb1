import { type ReactNode } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import { Note } from "./Card";

interface StateLayoutProps {
  isLoading?: boolean;
  isError?: boolean;
  isEmpty?: boolean;
  onRetry?: () => void;
  /** Override the loading body (defaults to skeleton rows). */
  loading?: ReactNode;
  /** Empty-state copy + optional CTA. */
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  errorMessage?: string;
  children: ReactNode;
}

/** The single wrapper for the four data states: loading, error, empty, success. */
export function StateLayout({
  isLoading,
  isError,
  isEmpty,
  onRetry,
  loading,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  emptyAction,
  errorMessage = "This could not be loaded.",
  children,
}: StateLayoutProps) {
  if (isLoading) {
    return (
      <>{loading ?? (
        <div className="space-y-3 p-4" role="status" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
          <span className="sr-only">Loading</span>
        </div>
      )}</>
    );
  }
  if (isError) {
    return (
      <Note title={errorMessage}>
        {onRetry && <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>Try again</Button>}
      </Note>
    );
  }
  if (isEmpty) {
    return (
      <Note title={emptyTitle}>
        {emptyDescription}
        {emptyAction && <div className="mt-3">{emptyAction}</div>}
      </Note>
    );
  }
  return <>{children}</>;
}
