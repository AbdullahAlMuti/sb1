export interface OpenAlert {
  message: string;
  metadata: { count?: number; last_at?: string } | null;
}

const PROBLEMS: Record<string, string> = {
  key: "OpenAI refused the key. Check it in Settings.",
  limit: "OpenAI's credit or rate limit is used up",
  down: "The AI service did not answer",
};

export const aiProblemText = (code: string) => PROBLEMS[code] ?? "The AI service did not answer";

/** The warning that AI titles and descriptions stopped; the server closes it once a text works again. */
export const aiAlertItem = (alert: OpenAlert) => {
  const n = alert.metadata?.count ?? 1;
  return { to: "/settings", title: "AI writing has stopped", sub: aiProblemText(alert.message), end: `${n.toLocaleString("en-US")} failed` };
};
