/** Models the writer functions can call; they talk to OpenAI only. */
export const MODELS = [
  { value: "gpt-4o-mini", label: "GPT-4o mini", hint: "Fast and cheap" },
  { value: "gpt-4o", label: "GPT-4o", hint: "Better texts, costs more" },
];

/** The same check the server does before it uses a key. */
export function keyProblem(key: string): string | null {
  const k = key.trim();
  if (!k) return null;
  return k.startsWith("sk-") && k.length > 20 && !/\s/.test(k) ? null : "An OpenAI key starts with sk- and is longer than 20 characters.";
}
