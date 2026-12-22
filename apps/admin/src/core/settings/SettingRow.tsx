import { type ReactNode } from "react";
import { cn } from "@repo/ui/lib/utils";

/** One setting: name and a line of explanation on the left, the field on the right. */
export function SettingRow({ label, hint, htmlFor, wide, children }: { label: string; hint?: ReactNode; htmlFor?: string; wide?: boolean; children: ReactNode }) {
  const Name = htmlFor ? "label" : "span";
  return (
    <div className="grid gap-x-8 gap-y-2 border-t border-border px-4 py-4 first:border-t-0 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
      <div>
        <Name {...(htmlFor ? { htmlFor } : {})} className="block text-[13px] font-medium">{label}</Name>
        {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
      <div className={cn("min-w-0", !wide && "max-w-md")}>{children}</div>
    </div>
  );
}
