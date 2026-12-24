// Reads the links and CSV files sellers give the Bulk Lister.
// Nothing is dropped silently: every line comes back, ready or with a reason.

export type SupplierKey = "amazon" | "walmart" | "aliexpress";

export type LinkCheck =
  | { ok: true; url: string; supplier: SupplierKey; supplierItemId: string }
  | { ok: false; reason: string };

export type PriceCheck = { state: "empty" } | { state: "ok"; price: number } | { state: "unclear" };

export interface BulkRow {
  url: string;
  title?: string;
  price?: string;
  sku?: string;
}

export interface CheckedRow {
  /** What the seller typed, so a rejected link can be copied and fixed. */
  input: string;
  state: "ready" | "fix" | "bad";
  reason?: string;
  url?: string;
  supplier?: SupplierKey;
  supplierItemId?: string;
  title?: string;
  price?: number;
  /** The price as written, when it could not be read safely. */
  rawPrice?: string;
  sku?: string;
}

export const TITLE_LIMIT = 80;
export const SKU_LIMIT = 50;

const bad = (reason: string): LinkCheck => ({ ok: false, reason });
const isHost = (host: string, name: string) => host === name || host.endsWith(`.${name}`);
/** The store in any country: amazon.de, amazon.co.uk, but not amazon.com.example.org. */
const isStore = (host: string, name: string) => new RegExp(`(^|\\.)${name}\\.(?:[a-z]{2,3}|com?\\.[a-z]{2})$`).test(host);
const US_ONLY = "Only the US store works for now. Prices must be in US dollars.";
const NOT_A_PRODUCT = "This is not a product page. Open one product and copy its link.";

export function checkLink(input: string): LinkCheck {
  const text = input.trim();
  let link: URL;
  try {
    link = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return bad("This is not a web link.");
  }
  const host = link.hostname.toLowerCase();
  const path = link.pathname;
  if (!host.includes(".")) return bad("This is not a web link.");

  if (["a.co", "amzn.to", "amzn.eu", "amzn.com", "walmrt.us", "s.click.aliexpress.com", "a.aliexpress.com"].includes(host)) {
    return bad("This is a short link. Open it, then copy the full product link.");
  }

  if (isStore(host, "amazon")) {
    if (!isHost(host, "amazon.com")) return bad(US_ONLY);
    const id = path.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin)\/([A-Z0-9]{10})(?=[/?]|$)/i)?.[1];
    if (!id) return bad(NOT_A_PRODUCT);
    const asin = id.toUpperCase();
    return { ok: true, url: `https://www.amazon.com/dp/${asin}`, supplier: "amazon", supplierItemId: asin };
  }

  if (isStore(host, "walmart")) {
    if (!isHost(host, "walmart.com")) return bad(US_ONLY);
    const match = path.match(/^\/ip\/(?:[^/]+\/)?(\d+)\/?$/);
    if (!match) return bad(NOT_A_PRODUCT);
    return { ok: true, url: `https://www.walmart.com${path.replace(/\/$/, "")}`, supplier: "walmart", supplierItemId: match[1] };
  }

  if (isStore(host, "aliexpress")) {
    const us = isHost(host, "aliexpress.us");
    if (!us && !isHost(host, "aliexpress.com")) return bad("Use the aliexpress.com link for this product.");
    const id = path.match(/\/(?:item|i)\/(?:[^/]+\/)?(\d+)(?:\.html)?\/?$/i)?.[1];
    if (!id) return bad(NOT_A_PRODUCT);
    return {
      ok: true,
      url: `https://www.aliexpress.${us ? "us" : "com"}/item/${id}.html`,
      supplier: "aliexpress",
      supplierItemId: id,
    };
  }

  if (isStore(host, "temu")) return bad("Temu is not supported yet.");
  return bad("This supplier is not supported yet.");
}

/**
 * Reads a US dollar price written the American or the European way.
 * "1,299" could mean 1299 or 1.299, so it is never guessed.
 */
export function readPrice(input: string | undefined): PriceCheck {
  const text = (input ?? "").trim();
  if (!text) return { state: "empty" };
  const number = text.replace(/^(?:US\s*)?\$|^USD|USD$|\$$/gi, "").replace(/[\s\u00a0\u202f']/g, "");
  const unclear: PriceCheck = { state: "unclear" };
  if (!/^[\d.,]+$/.test(number)) return unclear;

  let plain: string | null = null;
  if (/^\d+$/.test(number)) plain = number;
  else if (/^\d*[.,]\d{1,2}$/.test(number)) plain = number.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(number) || /^\d{1,3}(,\d{3}){2,}$/.test(number)) plain = number.replace(/,/g, "");
  else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(number) || /^\d{1,3}(\.\d{3}){2,}$/.test(number)) {
    plain = number.replace(/\./g, "").replace(",", ".");
  }
  const price = plain === null ? NaN : Number(plain);
  return price > 0 && price < 1_000_000 ? { state: "ok", price } : unclear;
}

const LINK = /https?:\/\/[^\s"'<>]+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s"'<>]*/gi;

/** Puts a space between links pasted right after each other. A link inside another link's query (?url=https://…) stays there. */
const separate = (line: string) => line
  .replace(/[,;|](?=\s*(?:https?:\/\/|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}\/))/gi, " ")
  .replace(/[^\s=](?=https?:\/\/)/gi, "$& ");

/** Finds links in pasted text. A line without any link comes back as it is. */
export function readPaste(text: string): BulkRow[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const links = separate(line).match(LINK);
    if (links) return links.map((url) => ({ url: url.replace(/[),.;\]]+$/, "") }));
    return line.trim() ? [{ url: line.trim() }] : [];
  });
}

/** Reads quoted text, line breaks inside quotes, and comma, semicolon or tab files. */
export function readCells(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const outsideQuotes = firstLine.replace(/"[^"]*"/g, "");
  const separator = [",", ";", "\t"]
    .map((s) => ({ s, n: outsideQuotes.split(s).length }))
    .sort((a, b) => b.n - a.n)[0].s;

  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    rows[rows.length - 1].push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { cell = ""; quoted = true; }
    else if (c === separator) endCell();
    else if (c === "\n") { endCell(); rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  endCell();
  return rows.filter((row) => row.some(Boolean));
}

const COLUMNS = {
  url: ["url", "link", "supplier_url", "product_url", "supplier_link", "product_link"],
  title: ["title", "ebay_title", "name"],
  price: ["price", "ebay_price"],
  sku: ["sku", "custom_label"],
};

export function readCsv(text: string): BulkRow[] {
  const rows = readCells(text);
  if (!rows.length) return [];
  const names = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const column = (key: keyof typeof COLUMNS) => names.findIndex((n) => COLUMNS[key].includes(n));
  const at = { url: column("url"), title: column("title"), price: column("price"), sku: column("sku") };
  const isLink = (value: string) => checkLinkLike(value);
  const hasHeader = at.url >= 0 || !rows[0].some(isLink);

  return (hasHeader ? rows.slice(1) : rows).map((row) => {
    const pick = (i: number) => (hasHeader && i >= 0 ? row[i] || undefined : undefined);
    const url = pick(at.url) ?? row.find(isLink) ?? row.join(" ").trim();
    return { url, title: pick(at.title), price: pick(at.price), sku: pick(at.sku) };
  });
}

function checkLinkLike(value: string): boolean {
  return /^(https?:\/\/|www\.)\S+$/i.test(value) || /^\S+\.(com|us)\/\S+$/i.test(value);
}

export const productKey = (supplier: string | null | undefined, id: string | null | undefined) => `${supplier ?? ""}:${id ?? ""}`;

/** Gives every row one clear answer. `queued` and `listed` hold productKey() values. */
export function checkRows(rows: BulkRow[], known: { queued: Set<string>; listed: Set<string> }): CheckedRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const link = checkLink(row.url);
    if (link.ok === false) return { input: row.url, state: "bad", reason: link.reason };

    const checked: CheckedRow = { input: row.url, state: "ready", url: link.url, supplier: link.supplier, supplierItemId: link.supplierItemId };
    const key = productKey(link.supplier, link.supplierItemId);
    const refuse = (reason: string): CheckedRow => ({ ...checked, state: "bad", reason });
    if (seen.has(key)) return refuse("Repeated. The same product is already in this list.");
    seen.add(key);
    if (known.queued.has(key)) return refuse("This product is already in your queue.");
    if (known.listed.has(key)) return refuse("You already have this product in your listings.");

    if (row.sku) checked.sku = row.sku.slice(0, SKU_LIMIT);
    if (row.title) checked.title = row.title;
    const price = readPrice(row.price);
    if (price.state === "ok") checked.price = price.price;
    return settle(price.state === "unclear" ? { ...checked, rawPrice: row.price } : checked);
  });
}

/** Works out again if a row is ready, after the seller edited it. */
export function settle(row: CheckedRow): CheckedRow {
  if (row.state === "bad") return row;
  if (row.rawPrice !== undefined) {
    return { ...row, state: "fix", reason: `The price “${row.rawPrice}” is unclear. Type the price in US dollars.` };
  }
  if (row.title && row.title.length > TITLE_LIMIT) {
    return { ...row, state: "fix", reason: `The title is ${row.title.length} characters. eBay allows ${TITLE_LIMIT}.` };
  }
  return { ...row, state: "ready", reason: undefined };
}
