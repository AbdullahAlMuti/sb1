import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@repo/ui/components/ui/dialog";
import { mayLeave } from "@/core/settings/leave";

const load = () => import("./SearchResults");
const SearchResults = lazy(load);

/** One search for the whole admin: the button in the menu, or Ctrl+K anywhere. */
export function AdminSearch() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (to: string) => {
    if (to !== location.pathname && !mayLeave()) return;
    setOpen(false);
    navigate(to);
  };

  return (
    <>
      <button
        type="button"
        aria-label="Search"
        aria-keyshortcuts="Control+K"
        onPointerEnter={() => void load().catch(() => undefined)}
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-lg text-muted-foreground hover:text-foreground md:mb-3 md:h-9 md:w-full md:justify-start md:border md:border-border md:px-2.5"
      >
        <Search className="h-4 w-4" />
        <span className="hidden flex-1 text-left md:block">Search</span>
        <kbd className="hidden font-sans text-xs md:block">Ctrl K</kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="top-[12vh] translate-y-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <Suspense fallback={<div className="h-[420px] max-h-[60vh]" />}><SearchResults onGo={go} /></Suspense>
        </DialogContent>
      </Dialog>
    </>
  );
}
