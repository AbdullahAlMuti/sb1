import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { Input } from "@repo/ui/components/ui/input";
import { cn } from "@repo/ui/lib/utils";

export const cardClass = "min-w-0 overflow-hidden rounded-xl border border-border bg-card";
export const linkClass = "text-[13px] font-medium text-blue-700 hover:underline dark:text-blue-400";

export function CardHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex h-12 items-center justify-between gap-3 px-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </div>
  );
}

export function Note({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="text-[13px] font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-[13px] text-muted-foreground">{children}</div>}
    </div>
  );
}

export interface Stat {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  to?: string;
}

/** One card split into equal numbers. */
export function StatCard({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <section aria-label={label} className={cardClass}>
      <div className="-ml-px -mt-px grid grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const body = (
            <>
              <span className="text-[13px] text-muted-foreground">{s.label}</span>
              <span className="text-[22px] font-semibold leading-8 tabular-nums">{s.value}</span>
              {s.note && <span className="text-xs text-muted-foreground">{s.note}</span>}
            </>
          );
          const box = "flex min-w-0 flex-col border-l border-t border-border p-4";
          return s.to ? (
            <Link key={s.label} to={s.to} className={cn(box, "hover:bg-muted/60")}>{body}</Link>
          ) : (
            <div key={s.label} className={box}>{body}</div>
          );
        })}
      </div>
    </section>
  );
}

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export const tabRowClass = "flex min-w-0 gap-5 overflow-x-auto [scrollbar-width:none]";
export const tabClass = (active: boolean) =>
  cn(
    "flex h-12 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13px] font-medium",
    active ? "border-blue-600 text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
  );

/** Filter tabs on top of a table card, with an optional search box on the right. */
export function TabBar({ tabs, value, onChange, children }: { tabs: TabItem[]; value: string; onChange: (id: string) => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-border px-4">
      <div className={tabRowClass} role="group" aria-label="Filter">
        {tabs.map((t) => (
          <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => onChange(t.id)} className={tabClass(value === t.id)}>
            {t.label}
            {t.count != null && <span className="font-normal tabular-nums text-muted-foreground">{t.count.toLocaleString("en-US")}</span>}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative my-1.5 min-w-0 flex-1 basis-60 sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-lg pl-9 text-[13px]"
      />
    </div>
  );
}
