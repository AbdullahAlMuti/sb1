/** What the admin's warning says: the key was refused, the credit or rate limit is used up, or the service is down. */
export type AiProblem = "key" | "limit" | "down";

export const aiProblem = (status: number): AiProblem =>
  status === 401 || status === 403 ? "key" : status === 402 || status === 429 ? "limit" : "down";

/** Opens the admin's AI warning, or closes it when a text worked (null). Never gets in the customer's way. */
export async function reportAi(
  // deno-lint-ignore no-explicit-any
  supabase: { rpc(fn: string, args: Record<string, unknown>): PromiseLike<any> },
  problem: AiProblem | null,
): Promise<void> {
  try {
    const { error } = await supabase.rpc("record_ai_result", { p_problem: problem });
    if (error) console.error("[ai-health]", error.message);
  } catch (error) {
    console.error("[ai-health]", error);
  }
}
