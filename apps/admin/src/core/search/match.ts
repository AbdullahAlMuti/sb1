export interface SearchPage {
  to: string;
  title: string;
  /** Section or parent page, shown behind the title. */
  place?: string;
  /** Other words people may type for it. */
  words?: string;
}

/** Pages that contain every typed word; matches in the title come first. */
export function searchPages(pages: SearchPage[], query: string, limit = 8): SearchPage[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return pages.slice(0, limit);
  const score = (p: SearchPage) => {
    const title = p.title.toLowerCase();
    const all = `${title} ${p.place ?? ""} ${p.words ?? ""}`.toLowerCase();
    if (!words.every((w) => all.includes(w))) return 0;
    return title.startsWith(words[0]) ? 3 : words.some((w) => title.includes(w)) ? 2 : 1;
  };
  return pages
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.p);
}

/** eBay order numbers are digits and dashes; anything shorter matches too much. */
export function asOrderNumber(query: string): string | null {
  const q = query.trim().replace(/^#/, "");
  return /^[\d-]{5,20}$/.test(q) && q.replace(/-/g, "").length >= 5 ? q : null;
}
