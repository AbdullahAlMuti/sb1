import { type LucideIcon } from "lucide-react";
import { type ReactNode } from "react";
import { SectionTabRow } from "./SectionTabs";

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Accepted for older callers, not drawn. */
  icon?: LucideIcon;
  /** Right-aligned actions (buttons, etc.). */
  actions?: ReactNode;
}

/** Standard page header, with the section tabs of the page when it has them. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="space-y-2">
      <div className="flex min-h-9 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-7 text-foreground">{title}</h1>
          {description && <p className="max-w-3xl text-[13px] text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <SectionTabRow />
    </div>
  );
}
