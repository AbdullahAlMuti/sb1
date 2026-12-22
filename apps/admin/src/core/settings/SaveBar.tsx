import { useEffect, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { mayLeave, setUnsaved } from "./leave";

interface SaveBarProps {
  dirty: boolean;
  saving?: boolean;
  /** Why saving is not possible yet. */
  problem?: string | null;
  /** Who the change reaches. */
  note?: ReactNode;
  saveLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
}

/** Appears at the bottom once something changed, and asks before the change is lost. */
export function SaveBar({ dirty, saving, problem, note, saveLabel = "Save", onSave, onDiscard }: SaveBarProps) {
  useEffect(() => {
    if (!dirty) return;
    setUnsaved(true);
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.origin !== location.origin || link.pathname === location.pathname) return;
      if (!mayLeave()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      setUnsaved(false);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  if (!dirty) return null;
  return (
    <div role="region" aria-label="Unsaved changes" className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-lg">
      <div className="min-w-0 text-[13px]">
        <span className="font-medium">Unsaved changes</span>
        {problem ? (
          <span role="alert" className="block text-xs text-red-700 dark:text-red-400">{problem}</span>
        ) : (
          note && <span className="block text-xs text-muted-foreground">{note}</span>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="h-9 text-[13px]" onClick={onDiscard} disabled={saving}>Discard</Button>
        <Button size="sm" className="h-9 text-[13px]" onClick={onSave} disabled={saving || !!problem}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
