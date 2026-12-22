import { useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@repo/ui/components/ui/button";
import { Calendar } from "@repo/ui/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/ui/popover";
import { cn } from "@repo/ui/lib/utils";

const QUICK = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "thisweek", label: "This week" },
  { value: "lastweek", label: "Last week" },
  { value: "last90days", label: "Last 90 days" },
  { value: "thisyear", label: "This year" },
  { value: "lastyear", label: "Last year" },
];

export function PeriodPicker(props: {
  value: string;
  label: string;
  range: DateRange | undefined;
  months: { value: string; label: string }[];
  onPreset: (value: string) => void;
  onCustom: (range: { from: Date; to: Date }) => void;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();

  const option = (o: { value: string; label: string }) => (
    <button
      key={o.value}
      type="button"
      onClick={() => {
        props.onPreset(o.value);
        setOpen(false);
      }}
      className={cn("flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted", props.value === o.value && "font-medium")}
    >
      {o.label}
      {props.value === o.value && <Check className="h-4 w-4" />}
    </button>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setCustom(false);
          setDraft(props.value === "custom" ? props.range : undefined);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium hover:bg-muted hover:text-foreground">
          <CalendarDays className="h-4 w-4 text-foreground/60" />
          <span className="truncate">{props.label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-foreground/50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align={props.align ?? "start"} className="w-auto rounded-lg p-1.5">
        {custom ? (
          <div>
            <Calendar
              mode="range"
              selected={draft}
              onSelect={setDraft}
              defaultMonth={draft?.from ?? props.range?.from}
              disabled={{ after: new Date() }}
              classNames={{
                cell: "h-9 w-9 p-0 text-center text-sm [&:has([aria-selected])]:bg-muted",
                day: "h-9 w-9 rounded-md p-0 text-sm font-normal hover:bg-muted",
                day_today: "font-semibold underline underline-offset-4",
                day_range_middle: "aria-selected:bg-muted aria-selected:text-foreground",
              }}
            />
            <div className="flex justify-end gap-2 border-t border-border p-2">
              <Button variant="ghost" size="sm" className="rounded-md hover:bg-muted hover:text-foreground" onClick={() => setCustom(false)}>Back</Button>
              <Button
                size="sm"
                className="rounded-md bg-foreground text-background hover:bg-foreground/85"
                disabled={!draft?.from}
                onClick={() => {
                  if (!draft?.from) return;
                  props.onCustom({ from: draft.from, to: draft.to ?? draft.from });
                  setOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex max-h-[340px] gap-1.5">
            <div className="w-36">
              {QUICK.map(option)}
              <button type="button" onClick={() => setCustom(true)} className={cn("mt-1 w-full rounded border-t border-border px-2 py-2 text-left text-sm hover:bg-muted", props.value === "custom" && "font-medium")}>
                Custom range…
              </button>
            </div>
            <div className="w-44 overflow-y-auto border-l border-border pl-1.5">{props.months.map(option)}</div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
