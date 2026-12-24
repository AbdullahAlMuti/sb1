import { useAdminMutation } from "@/core/data/mutate";
import { update, logAdminAction } from "@/core/data/resource";
import { keys } from "@/core/data/keys";
import { type QueueSource } from "./useQueues";

/**
 * Bulk Lister products are read-only here. Only the seller can see if a draft is already
 * on eBay, so putting one back from outside could list the same product twice.
 */
export type ManagedSource = Exclude<QueueSource, "bulk">;
export const isManaged = (source: QueueSource): source is ManagedSource => source !== "bulk";

const TABLE: Record<ManagedSource, string> = {
  background: "background_jobs",
  extension: "extension_jobs",
};

// "queued" is a valid status in both CHECK constraints, so requeue is uniform;
// the cleared/cancel fields differ per table.
const RETRY_PATCH: Record<ManagedSource, Record<string, unknown>> = {
  background: { status: "queued", error: null, locked_at: null, locked_by: null, run_after: new Date().toISOString() },
  extension: { status: "queued", error_message: null, next_retry_at: new Date().toISOString() },
};

const CANCEL_PATCH: Record<ManagedSource, Record<string, unknown>> = {
  background: { status: "dead_letter" },
  extension: { status: "cancelled" },
};

export function useRetryJob() {
  return useAdminMutation<{ source: ManagedSource; id: string }, unknown>(
    async ({ source, id }) => {
      await update(TABLE[source], id, RETRY_PATCH[source]);
      await logAdminAction({ action: "queue_job_retried", entityType: TABLE[source], entityId: id });
    },
    { invalidate: [keys.queues.all], successMessage: "Job requeued" },
  );
}

export function useCancelJob() {
  return useAdminMutation<{ source: ManagedSource; id: string; reason: string }, unknown>(
    async ({ source, id, reason }) => {
      await update(TABLE[source], id, CANCEL_PATCH[source]);
      await logAdminAction({ action: "queue_job_cancelled", entityType: TABLE[source], entityId: id, reason });
    },
    { invalidate: [keys.queues.all], successMessage: "Job cancelled" },
  );
}
