import {
  addMilliseconds, differenceInCalendarDays, endOfDay, endOfMonth, endOfWeek, endOfYear, format,
  isSameDay, isSameYear, startOfDay, startOfMonth, startOfWeek, startOfYear, subDays, subMonths, subWeeks, subYears,
} from "date-fns";

/** One of the names below, "custom", or "month:YYYY-MM". */
export type PeriodPreset = string;
export interface Period { from?: Date; to?: Date }

const LABELS: Record<string, string> = {
  all: "All time", last90days: "Last 90 days", today: "Today", yesterday: "Yesterday",
  thisweek: "This week", lastweek: "Last week", thismonth: "This month", lastmonth: "Last month",
  thisyear: "This year", lastyear: "Last year",
};

export const monthPreset = (d: Date) => `month:${format(d, "yyyy-MM")}`;

function presetMonth(preset: PeriodPreset) {
  const match = /^month:(\d{4})-(\d{2})$/.exec(preset);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, 1) : null;
}

export function recentMonths(now = new Date()) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = subMonths(now, i);
    return { value: monthPreset(d), label: format(d, "MMMM yyyy") };
  });
}

/** Undefined means no limit (all time). */
export function presetRange(preset: PeriodPreset, now = new Date()): { from: Date; to: Date } | undefined {
  const week = { weekStartsOn: 1 } as const;
  switch (preset) {
    case "last90days": return { from: startOfDay(subDays(now, 90)), to: endOfDay(now) };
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
  return LABELS[preset] ?? (month ? format(month, "MMMM yyyy") : "Select period");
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
