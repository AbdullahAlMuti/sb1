import { differenceInCalendarDays, format } from "date-fns";
import { describe, expect, it } from "vitest";
import { listedPreset, parseTypedDate, presetLabel, presetRange, PRESETS } from "./period";

const now = new Date(2026, 11, 22, 16, 48);
const days = (preset: string) => {
  const r = presetRange(preset, now)!;
  return [format(r.from, "yyyy-MM-dd"), format(r.to, "yyyy-MM-dd")];
};

describe("presetRange", () => {
  it.each([7, 30, 90, 365])("counts today as one of the last %i days", (n) => {
    const r = presetRange(`last${n}days`, now)!;
    expect(differenceInCalendarDays(r.to, r.from) + 1).toBe(n);
    expect(format(r.to, "yyyy-MM-dd")).toBe("2026-12-22");
  });

  it("covers whole days, weeks, months and years", () => {
    expect(days("yesterday")).toEqual(["2026-12-21", "2026-12-21"]);
    expect(days("lastweek")).toEqual(["2026-12-14", "2026-12-20"]);
    expect(days("lastmonth")).toEqual(["2026-11-01", "2026-11-30"]);
    expect(days("lastyear")).toEqual(["2025-01-01", "2025-12-31"]);
    expect(days("month:2026-02")).toEqual(["2026-02-01", "2026-02-28"]);
  });

  it("knows every preset on offer; only All time has no limit", () => {
    expect(PRESETS.filter((p) => !presetRange(p.value, now)).map((p) => p.value)).toEqual(["all"]);
    expect(presetLabel("last30days")).toBe("Last 30 days");
  });
});

it("matches a month to the preset that means the same", () => {
  expect(listedPreset("month:2026-12", now)).toBe("thismonth");
  expect(listedPreset("month:2026-11", now)).toBe("lastmonth");
  expect(listedPreset("month:2026-10", now)).toBe("month:2026-10");
});

describe("parseTypedDate", () => {
  it.each(["Dec 1, 2026", "december 1, 2026", "1 Dec 2026", "2026-12-01", " 12/1/2026 "])("reads %s", (text) => {
    expect(parseTypedDate(text, now)).toEqual(new Date(2026, 11, 1));
  });
  it("accepts today", () => expect(parseTypedDate("2026-12-22", now)).toEqual(new Date(2026, 11, 22)));
  it.each(["", "soon", "Feb 30, 2026", "12/1/26", "2026-12-23"])("rejects %j", (text) => {
    expect(parseTypedDate(text, now)).toBeNull();
  });
});
