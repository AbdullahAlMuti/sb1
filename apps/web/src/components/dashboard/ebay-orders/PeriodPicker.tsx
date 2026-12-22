import { useEffect, useState } from "react";
import { endOfDay, format, startOfMonth, subMonths } from "date-fns";
import { ArrowRight, CalendarDays, Check, ChevronDown } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { Button } from "@repo/ui/components/ui/button";
import { Calendar } from "@repo/ui/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/ui/popover";
import { useIsMobile } from "@repo/ui/hooks/use-mobile";
import { cn } from "@repo/ui/lib/utils";
import { listedPreset, parseTypedDate, presetLabel, presetRange, PRESETS, type Period } from "./period";

interface Draft extends Period { preset: string }

/** Days still to come can't hold any data, so a running period is shown up to today. */
const untilToday = (range: Period | undefined): Period => {
  const today = endOfDay(new Date());
  return { from: range?.from, to: range?.to && range.to > today ? today : range?.to };
};

/** Presets beside a two-month calendar, as in Shopify. Nothing changes until Apply. */
export function PeriodPicker(props: {
  value: string;
  label: string;
  range: DateRange | undefined;
  onPreset: (value: string) => void;
  onCustom: (range: { from: Date; to: Date }) => void;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  // Read here, not in the panel: the hook only knows the answer after its first render.
  const isMobile = useIsMobile();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-9 gap-2 rounded-lg px-3 text-[13px] font-medium hover:bg-muted hover:text-foreground">
          <CalendarDays className="h-4 w-4 text-foreground/60" />
          <span className="truncate">{props.label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-foreground/50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={props.align ?? "start"}
        collisionPadding={8}
        aria-label="Choose a period"
        className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl p-0"
      >
        <PeriodPanel {...props} isMobile={isMobile} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function PeriodPanel({ value, range, onPreset, onCustom, isMobile, onClose }: React.ComponentProps<typeof PeriodPicker> & { isMobile: boolean; onClose: () => void }) {
  const monthsShown = isMobile ? 1 : 2;
  /** The first month to show so that `end` is in the last one. */
  const monthFor = (end: Date | undefined) => subMonths(startOfMonth(end ?? new Date()), monthsShown - 1);

  const [draft, setDraft] = useState<Draft>(() => ({ preset: listedPreset(value), ...untilToday(range) }));
  const [month, setMonth] = useState(() => monthFor(untilToday(range).to));
  const [picking, setPicking] = useState(false);
  const [invalid, setInvalid] = useState({ from: false, to: false });

  const choose = (next: Draft, show = true) => {
    setDraft(next);
    setPicking(false);
    setInvalid({ from: false, to: false });
    if (show) setMonth(monthFor(next.to));
  };
  const choosePreset = (preset: string) => choose({ preset, ...untilToday(presetRange(preset)) });

  // The first click starts a new range and the second ends it, whichever way round they are.
  const clickDay = (day: Date) => {
    if (picking && draft.from) {
      const [from, to] = day < draft.from ? [day, draft.from] : [draft.from, day];
      choose({ preset: "custom", from, to }, false);
    } else {
      choose({ preset: "custom", from: day, to: undefined }, false);
      setPicking(true);
    }
  };

  const typeDate = (side: "from" | "to", date: Date | null) => {
    if (!date) return setInvalid((v) => ({ ...v, [side]: true }));
    let from = side === "from" ? date : draft.from ?? date;
    let to = side === "to" ? date : draft.to ?? date;
    if (from > to) from = to = date;
    choose({ preset: "custom", from, to });
  };

  const hasError = invalid.from || invalid.to;
  const listed = PRESETS.some((p) => p.value === draft.preset);
  const apply = () => {
    if (draft.preset !== "custom") onPreset(draft.preset);
    else if (draft.from) onCustom({ from: draft.from, to: draft.to ?? draft.from });
    onClose();
  };

  return (
    <div className="flex">
      {!isMobile && (
        <div role="group" aria-label="Presets" className="w-40 shrink-0 border-r border-border p-2">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={draft.preset === p.value}
              onClick={() => choosePreset(p.value)}
              className={cn("flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-muted", draft.preset === p.value && "bg-muted font-medium")}
            >
              {p.label}
              {draft.preset === p.value && <Check className="h-4 w-4" />}
            </button>
          ))}
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <div className="space-y-2 p-3 pb-0">
          {isMobile && (
            <select
              aria-label="Preset"
              value={draft.preset}
              onChange={(e) => choosePreset(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-base outline-none focus:border-foreground/50"
            >
              {!listed && <option value={draft.preset} disabled>{draft.preset === "custom" ? "Custom" : presetLabel(draft.preset)}</option>}
              {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2">
            <DateField label="Start date" date={draft.from} invalid={invalid.from} onType={(d) => typeDate("from", d)} onReset={() => setInvalid((v) => ({ ...v, from: false }))} />
            <ArrowRight className="h-4 w-4 shrink-0 text-foreground/50" />
            <DateField label="End date" date={draft.to} invalid={invalid.to} onType={(d) => typeDate("to", d)} onReset={() => setInvalid((v) => ({ ...v, to: false }))} />
          </div>
        </div>

        <Calendar
          mode="range"
          className="mx-auto"
          numberOfMonths={monthsShown}
          month={month}
          onMonthChange={setMonth}
          weekStartsOn={1}
          showOutsideDays={false}
          toDate={new Date()}
          selected={{ from: draft.from, to: draft.to }}
          onSelect={(_, day) => clickDay(day)}
          classNames={{
            months: "flex gap-6",
            month: "space-y-3",
            row: "mt-1 flex w-full",
            cell: "h-9 w-9 p-0 text-center text-sm [&:has(.range-end)]:rounded-r-md [&:has(.range-start)]:rounded-l-md [&:has([aria-selected])]:bg-muted",
            day: "h-9 w-9 rounded-md p-0 text-[13px] font-normal hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
            day_selected: "",
            day_today: "font-semibold underline underline-offset-4",
            day_disabled: "pointer-events-none text-foreground/30",
            day_range_start: "range-start !bg-foreground !text-background",
            day_range_end: "range-end !bg-foreground !text-background",
            day_range_middle: "",
          }}
        />

        <div className="mt-auto flex items-center justify-end gap-2 border-t border-border p-3">
          <p role="status" className="mr-auto text-xs text-destructive">{hasError && "Use a past date like Dec 1, 2026"}</p>
          <Button variant="outline" size="sm" className="rounded-lg hover:bg-muted hover:text-foreground" onClick={onClose}>Cancel</Button>
          <Button
            size="sm"
            className="rounded-lg bg-foreground text-background hover:bg-foreground/85"
            disabled={hasError || (draft.preset === "custom" && !draft.from)}
            onClick={apply}
          >
            Apply
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Reads the date when the field is left or Enter is pressed. */
function DateField({ label, date, invalid, onType, onReset }: {
  label: string;
  date: Date | undefined;
  invalid: boolean;
  onType: (date: Date | null) => void;
  onReset: () => void;
}) {
  const shown = date ? format(date, "MMM d, yyyy") : "";
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);

  const commit = () => {
    if (text.trim() === shown) {
      setText(shown);
      return onReset();
    }
    const typed = parseTypedDate(text);
    // The same day written another way changes nothing above, so tidy it here.
    if (typed && format(typed, "MMM d, yyyy") === shown) setText(shown);
    onType(typed);
  };

  return (
    <input
      type="text"
      aria-label={label}
      aria-invalid={invalid}
      placeholder={label}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        // Clear the error now, so Apply is clickable straight after a correction.
        if (invalid) onReset();
      }}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={cn("h-9 w-full min-w-0 rounded-lg border border-border bg-transparent px-2.5 text-base outline-none placeholder:text-foreground/55 focus:border-foreground/50 sm:text-[13px]", invalid && "border-destructive focus:border-destructive")}
    />
  );
}
