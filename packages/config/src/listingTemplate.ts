/** Places a listing template can fill in, and the product the previews show. */
export const TEMPLATE_FIELDS = [
  { name: "title", label: "Product title", sample: "Wireless Noise Cancelling Headphones, 40 Hour Battery" },
  { name: "description", label: "Description", sample: "<p>Over-ear headphones with active noise cancelling and soft memory foam cushions. One charge lasts up to 40 hours.</p>" },
  { name: "features", label: "Key features", sample: '<ul style="margin: 0; padding-left: 20px; line-height: 1.6;"><li>Active noise cancelling</li><li>Up to 40 hours of battery</li><li>Folds flat, with a carry case</li></ul>' },
  { name: "specifications", label: "Specifications", sample: '<table style="width: 100%; border-collapse: collapse; font-size: 14px;"><tr><td style="padding: 8px; border: 1px solid #ddd; width: 30%;"><strong>Connection</strong></td><td style="padding: 8px; border: 1px solid #ddd;">Bluetooth 5.2</td></tr><tr><td style="padding: 8px; border: 1px solid #ddd;"><strong>Weight</strong></td><td style="padding: 8px; border: 1px solid #ddd;">250 g</td></tr></table>' },
  { name: "brand", label: "Brand", sample: "Example Audio" },
  { name: "condition", label: "Condition", sample: "New" },
] as const;

/** The template filled with a sample product, the way the extension fills it: no pictures, no links. */
export function templatePreview(html: string): string {
  const filled = html.replace(/\{\{?(\w+)\}?\}/g, (_, name) => TEMPLATE_FIELDS.find((f) => f.name === name)?.sample ?? "");
  return filled.replace(/https?:\/\/[^\s<"]+/gi, "").replace(/<img[^>]*>/gi, "");
}

/** Why a template can't be saved; the database checks the same. */
export function templateProblem(name: string, html: string): string | null {
  if (!name.trim()) return "Give the template a name.";
  if (!/\{\{?description\}?\}/.test(html)) return "The template needs {description} where the text goes.";
  if (/<\s*\/?\s*(script|iframe|object|embed|form|link|meta|base)\b/i.test(html) || /[\s"'/]on[a-z]+\s*=/i.test(html) || /javascript:/i.test(html)) {
    return "eBay does not allow scripts, forms or embedded pages in a description.";
  }
  if (html.length > 50_000) return "The template is too long.";
  return null;
}
