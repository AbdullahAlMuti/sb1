import type { ReactNode } from "react";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

export const linkClass = "shrink-0 text-[13px] font-medium text-blue-700 underline-offset-4 hover:underline dark:text-blue-400";

export const cardClass = "min-w-0 overflow-hidden rounded-xl border border-border bg-card";

/** `bare` is for a section that sits inside a card shared with another one. */
export function Card({ title, action, bare, children }: { title: string; action?: ReactNode; bare?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className={bare ? "min-w-0" : cardClass}>
      <div className="flex h-12 items-center justify-between gap-3 px-4">
        <h2 className="font-[inherit] text-sm font-semibold leading-5">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Note = ({ children }: { children: ReactNode }) => <p className="px-4 py-8 text-center text-[13px] text-foreground/65">{children}</p>;

export const LoadingRows = ({ rows }: { rows: number }) => (
  <div aria-hidden>{Array.from({ length: rows }, (_, i) => <div key={i} className="px-4 py-3.5"><Skeleton className="h-4 w-full" /></div>)}</div>
);
