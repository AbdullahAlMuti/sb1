export interface MenuPage {
  page_key: string;
  name: string;
  route: string;
  is_visible: boolean;
  sort_order: number;
}

/** Pages whose number changes when one moves up (-1) or down (1). */
export function movePage(pages: MenuPage[], key: string, by: -1 | 1) {
  const from = pages.findIndex((p) => p.page_key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= pages.length) return [];
  const next = [...pages];
  [next[from], next[to]] = [next[to], next[from]];
  return next.map((p, i) => ({ page_key: p.page_key, sort_order: i })).filter((p, i) => next[i].sort_order !== p.sort_order);
}
