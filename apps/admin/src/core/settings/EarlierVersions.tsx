import { format } from "date-fns";
import { History } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@repo/ui/components/ui/dropdown-menu";
import { useEarlierVersions, type SettingRef } from "./store";

const when = (iso: string) => format(new Date(iso), "MMM d, yyyy, HH:mm");

/** Puts an earlier version back into the form; nothing changes for customers until it is saved. */
export function EarlierVersions<T>({ of, onPick }: { of: SettingRef; onPick: (value: T) => void }) {
  const { data = [] } = useEarlierVersions<T>(of);
  if (!data.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 text-[13px]"><History className="mr-2 h-4 w-4" />Earlier versions</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Bring back the version used until</DropdownMenuLabel>
        {data.map((v) => (
          <DropdownMenuItem
            key={v.id}
            className="tabular-nums"
            onClick={() => {
              onPick(v.value);
              toast.info("Earlier version is in the form. Save to use it.");
            }}
          >
            {when(v.replacedAt)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
