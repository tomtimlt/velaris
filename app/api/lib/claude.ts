/**
 * Optional Claude narration for the AI Bias board.
 *
 * Opt-in and on-demand only: unlike the local model this costs money per
 * call, so it never runs on a poll or interval — only when the "Claude"
 * button fires the `bias.claudeNarrative` mutation.
 */
const API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";
const GENERATE_TIMEOUT_MS = 30_000;
const MAX_TOKENS = 400;
const DEFAULT_MODEL = "claude-sonnet-5";

export async function completeClaude(prompt: string): Promise<{ text: string; model: string }> {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new Error("Missing ANTHROPIC_API_KEY on the server");
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;

  const res = await fetch(API_URL, {
    method: "POST",
    signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: MAX_TOKENS,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Claude API HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
  }

  const raw = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = raw.content?.find((b) => b.type === "text")?.text?.trim();
  if (!text) throw new Error("Claude returned no text");
  return { text, model };
}
