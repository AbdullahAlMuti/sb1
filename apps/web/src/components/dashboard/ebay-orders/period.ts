import {
  addMilliseconds, differenceInCalendarDays, endOfDay, endOfMonth, endOfWeek, endOfYear, format,
  isSameDay, isSameYear, isValid, parse, startOfDay, startOfMonth, startOfWeek, startOfYear, subDays, subMonths, subWeeks, subYears,
} from "date-fns";

/** One of the names below, "custom", or "month:YYYY-MM". */
export type PeriodPreset = string;
export interface Period { from?: Date; to?: Date }

/** The presets the picker offers, in order. */
export const PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7days", label: "Last 7 days" },
  { value: "last30days", label: "Last 30 days" },
  { value: "last90days", label: "Last 90 days" },
  { value: "last365days", label: "Last 365 days" },
  { value: "thisweek", label: "This week" },
  { value: "lastweek", label: "Last week" },
  { value: "thismonth", label: "This month" },
  { value: "lastmonth", label: "Last month" },
  { value: "thisyear", label: "This year" },
  { value: "lastyear", label: "Last year" },
  { value: "all", label: "All time" },
];

export const monthPreset = (d: Date) => `month:${format(d, "yyyy-MM")}`;

function presetMonth(preset: PeriodPreset) {
  const match = /^month:(\d{4})-(\d{2})$/.exec(preset);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, 1) : null;
}

/** The listed preset a period matches: the current "month:YYYY-MM" is "This month". */
export function listedPreset(preset: PeriodPreset, now = new Date()): PeriodPreset {
  if (preset === monthPreset(now)) return "thismonth";
  if (preset === monthPreset(subMonths(now, 1))) return "lastmonth";
  return preset;
}

const TYPED = ["MMMM d, yyyy", "MMM d, yyyy", "MMMM d yyyy", "MMM d yyyy", "d MMMM yyyy", "d MMM yyyy", "yyyy-MM-dd", "M/d/yyyy"];

/** A date typed by hand, or null when it can't be read or is in the future. */
export function parseTypedDate(text: string, now = new Date()): Date | null {
  for (const pattern of TYPED) {
    const d = parse(text.trim(), pattern, startOfDay(now));
    if (isValid(d) && d.getFullYear() >= 1995 && d <= now) return d;
  }
  return null;
}

/** Undefined means no limit (all time). */
export function presetRange(preset: PeriodPreset, now = new Date()): { from: Date; to: Date } | undefined {
  const week = { weekStartsOn: 1 } as const;
  // "Last N days" counts today as one of them.
  const lastDays = /^last(\d+)days$/.exec(preset);
  if (lastDays) return { from: startOfDay(subDays(now, Number(lastDays[1]) - 1)), to: endOfDay(now) };
  switch (preset) {
    case "today": return { from: startOfDay(now), to: endOfDay(now) };
    case "yesterday": return { from: startOfDay(subDays(now, 1)), to: endOfDay(subDays(now, 1)) };
    case "thisweek": return { from: startOfWeek(now, week), to: endOfWeek(now, week) };
    case "lastweek": return { from: startOfWeek(subWeeks(now, 1), week), to: endOfWeek(subWeeks(now, 1), week) };
    case "thismonth": return { from: startOfMonth(now), to: endOfMonth(now) };
    case "lastmonth": return { from: startOfMonth(subMonths(now, 1)), to: endOfMonth(subMonths(now, 1)) };
    case "thisyear": return { from: startOfYear(now), to: endOfYear(now) };
    case "lastyear": return { from: startOfYear(subYears(now, 1)), to: endOfYear(subYears(now, 1)) };
  }
  const month = presetMonth(preset);
  return month ? { from: startOfMonth(month), to: endOfMonth(month) } : undefined;
}

export function presetLabel(preset: PeriodPreset, range?: Period) {
  if (preset === "custom") {
    return range?.from
      ? `${format(range.from, "MMM d, yyyy")} – ${format(range.to ?? range.from, "MMM d, yyyy")}`
      : "Custom range";
  }
  const month = presetMonth(preset);
  return PRESETS.find((p) => p.value === preset)?.label ?? (month ? format(month, "MMMM yyyy") : "Select period");
}

/** How a range is written in a chart legend: "November", "2026", "Nov 3 – Nov 9". */
export function rangeName(from: Date, to: Date, now = new Date()) {
  const year = isSameYear(from, now) ? "" : ", yyyy";
  if (isWholeMonth(from, to)) return format(from, isSameYear(from, now) ? "MMMM" : "MMMM yyyy");
  if (isWholeYear(from, to)) return format(from, "yyyy");
  if (isSameDay(from, to)) return format(from, `MMM d${year}`);
  return `${format(from, `MMM d${year}`)} – ${format(to, `MMM d${year}`)}`;
}

const isWholeMonth = (from: Date, to: Date) => +from === +startOfMonth(from) && isSameDay(to, endOfMonth(from));
const isWholeYear = (from: Date, to: Date) => +from === +startOfYear(from) && isSameDay(to, endOfYear(from));

/** The month before a month, the year before a year, otherwise the same number of days just before. */
export function previousRange(from: Date, to: Date): { from: Date; to: Date } {
  if (isWholeMonth(from, to)) return { from: subMonths(from, 1), to: endOfMonth(subMonths(from, 1)) };
  if (isWholeYear(from, to)) return { from: subYears(from, 1), to: endOfYear(subYears(from, 1)) };
  const days = differenceInCalendarDays(to, from) + 1;
  return { from: subDays(from, days), to: addMilliseconds(from, -1) };
}

/** The same dates one year earlier. */
export function yearBefore(from: Date, to: Date): { from: Date; to: Date } {
  const end = subYears(to, 1);
  return { from: subYears(from, 1), to: isWholeMonth(from, to) ? endOfMonth(end) : end };
}

/** Like rangeName, but always as dates: "Oct 1 – Oct 17". */
export function spanText(from: Date, to: Date, now = new Date()) {
  const year = isSameYear(from, now) && isSameYear(to, now) ? "" : ", yyyy";
  return isSameDay(from, to) ? format(from, `MMM d${year}`) : `${format(from, `MMM d${isSameYear(from, to) ? "" : ", yyyy"}`)} – ${format(to, `MMM d${year}`)}`;
}
