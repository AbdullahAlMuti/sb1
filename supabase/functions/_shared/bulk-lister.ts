// Checks what the extension sends about a bulk item before it reaches the database.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OUTCOMES = ["listed", "failed", "skipped", "requeue"];
/** Reasons that would stop every other item too. */
const PAUSES = ["captcha", "ebay_signed_out", "ebay_limit", "limit", "window_closed"];

const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const amount = (value: unknown) => {
  const n = typeof value === "number" ? value : NaN;
  return n > 0 && n < 1e8 ? Math.round(n * 100) / 100 : null;
};

/** The arguments for bulk_finish, or null when the message makes no sense. */
export function finishArgs(body: Record<string, unknown>) {
  if (!OUTCOMES.includes(String(body.outcome))) return null;
  const r = (body.result && typeof body.result === "object" ? body.result : {}) as Record<string, unknown>;
  const image = text(r.image, 1000);
  const count = Number(r.variationCount);
  return {
    p_outcome: body.outcome as string,
    p_code: text(body.code, 40)?.replace(/[^a-z_]/g, "") || null,
    p_message: text(body.message, 500),
    p_result: {
      title: text(r.title, 300),
      image: image && /^https:\/\//.test(image) ? image : null,
      ebayPrice: amount(r.ebayPrice),
      supplierPrice: amount(r.supplierPrice),
      sku: text(r.sku, 100),
      variationCount: Number.isInteger(count) && count > 0 && count < 10000 ? count : null,
      draftId: draftId(r.draftId),
      listingId: UUID.test(String(r.listingId)) ? String(r.listingId) : null,
    },
    p_pause_code: PAUSES.includes(String(body.pause)) ? String(body.pause) : null,
  };
}

export function draftId(value: unknown): string | null {
  const id = String(value ?? "");
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}
