export type SectionType = "opening" | "features" | "specifications" | "whats_included" | "condition" | "shipping" | "returns" | "contact" | "custom";

export interface Section {
  key: string;
  type: SectionType;
  enabled: boolean;
  order: number;
  title: string;
  ai_guidance: string | null;
  static_html: string | null;
}

export interface WordRules {
  strip_supplier_names: boolean;
  supplier_names: string[];
  strip_product_ids: boolean;
  strip_prices: boolean;
  strip_urls: boolean;
  strip_images: boolean;
  blocked_terms: string[];
  banned_claim_phrases: string[];
  vero_brands: string[];
}

export interface Layout {
  sections: Section[];
  prompt_skeleton: string;
  output_format: string;
}

/** What `generate-titles` fills in. */
export const TITLE_FIELDS = ["{title}", "{brand}", "{category}"];
/** What the description writer fills in. */
export const DESCRIPTION_FIELDS = [
  "{sections_guidance}", "{blocked_terms}", "{banned_claim_phrases}",
  "{title}", "{brand}", "{category}", "{description}", "{bulletPoints}", "{features}", "{specifications}", "{condition}", "{price}",
];

/** Parts the AI answer always contains; they can be switched off, not removed. */
const BUILT_IN = ["title", "opening", "features", "specifications"];
export const isBuiltIn = (s: Section) => BUILT_IN.includes(s.key);

/** The heading is the product's own title, so it has no text to edit. */
export const isHeading = (s: Section) => s.key === "title" && s.type === "opening";

/** Fixed text wins over the AI's text when the description is put together. */
export const isFixedText = (s: Section) => s.static_html != null || ["shipping", "returns", "contact"].includes(s.type);

export const toLines = (words: string[] | undefined) => (words ?? []).join("\n");

/** One entry per line, without blanks and repeats. */
export function parseLines(text: string): string[] {
  const seen = new Set<string>();
  return text.split("\n").map((t) => t.trim()).filter((t) => {
    const k = t.toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const renumber = (sections: Section[]) => sections.map((s, i) => ({ ...s, order: i + 1 }));
export const inOrder = (sections: Section[]) => renumber([...sections].sort((a, b) => (a.order || 0) - (b.order || 0)));

export function moveSection(sections: Section[], index: number, by: -1 | 1): Section[] {
  const to = index + by;
  if (to < 0 || to >= sections.length) return sections;
  const next = [...sections];
  [next[index], next[to]] = [next[to], next[index]];
  return renumber(next);
}

export const removeSection = (sections: Section[], key: string) => renumber(sections.filter((s) => s.key !== key || isBuiltIn(s)));

export function addSection(sections: Section[], kind: "ai" | "fixed"): Section[] {
  let n = 1;
  while (sections.some((s) => s.key === `custom_${n}`)) n += 1;
  const fixed = kind === "fixed";
  return renumber([...sections, { key: `custom_${n}`, type: "custom", enabled: true, order: 0, title: "", ai_guidance: fixed ? null : "", static_html: fixed ? "" : null }]);
}

export function titleProblem(prompt: string): string | null {
  if (!prompt.trim()) return "The instructions cannot be empty.";
  if (!prompt.includes("{title}")) return "Keep {title} in the instructions, or the AI never sees the product.";
  return null;
}

export function layoutProblem({ sections, prompt_skeleton }: Layout): string | null {
  if (!sections.some((s) => s.enabled)) return "Keep at least one part switched on.";
  for (const s of sections) {
    if (!s.enabled || isHeading(s)) continue;
    if (!isBuiltIn(s) && !s.title.trim()) return "Give every part a name.";
    if (!(isFixedText(s) ? s.static_html : s.ai_guidance)?.trim()) return `Write something for “${s.title || s.key}” or switch it off.`;
  }
  const missing = ["{sections_guidance}", "{title}"].find((f) => !prompt_skeleton.includes(f));
  return missing ? `Keep ${missing} in the main instructions.` : null;
}
