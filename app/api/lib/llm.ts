/**
 * Optional local LLM. Localhost only — never a remote fallback.
 *
 * Probe Ollama (:11434) and LM Studio (:1234) in parallel with a 1.2s
 * timeout, memoised 5 minutes. `fetchJson` is the wrong tool here: it is a
 * GET with no body, and the browser UA it attaches is irrelevant on loopback.
 */
const PROBE_MS = 1_200;
const PROBE_TTL = 5 * 60_000;

/**
 * A hybrid-reasoning local model (Qwen3, DeepSeek-R1-style) spends a first,
 * separate token budget on chain-of-thought before it writes anything into
 * `content`. Observed live against LM Studio + Qwen3.5 9B at ~5 tok/s: a 20s
 * budget bought 100-150 reasoning tokens and zero content; the OpenAI-style
 * `enable_thinking: false` / Ollama `think: false` switches below are sent as
 * a free, best-effort hint (harmless if the backend ignores them, and this
 * one measurably did — a 90s run still timed out with none of a 1200-token
 * budget spent on `content`).
 *
 * So the real fix is not the flag, it's making these two numbers agree: a
 * budget the timeout cannot possibly cover is a bug independent of whether
 * thinking gets suppressed. GENERATE_TIMEOUT_MS ≈ MAX_TOKENS / 5 tok/s (the
 * measured floor), with headroom, so a model that ignores the hint and reasons
 * for its entire budget still finishes inside the deadline. This is a
 * background, non-blocking, 30-minute-cached query — the board renders
 * without it — so the wait costs nothing but the narration panel's own
 * spinner, but it still has to end.
 */
const GENERATE_TIMEOUT_MS = 150_000;
const MAX_TOKENS = 700;

export type LocalLlm = {
  available: boolean;
  provider: "ollama" | "lmstudio" | "env" | null;
  baseUrl: string | null;
  model: string | null;
};

let probeMemo: { at: number; value: LocalLlm } | null = null;

function isLoopback(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "::1";
  } catch {
    return false;
  }
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function firstModel(raw: unknown, provider: "ollama" | "lmstudio"): string | null {
  if (!raw || typeof raw !== "object") return null;
  if (provider === "ollama") {
    const models = (raw as { models?: { name?: string }[] }).models;
    return models?.[0]?.name ?? null;
  }
  const data = (raw as { data?: { id?: string }[] }).data;
  // The list also carries embedding models (e.g. "text-embedding-..."), which
  // don't speak /v1/chat/completions. Skip them rather than silently picking
  // one and having every generation fail.
  return data?.find((m) => m.id && !/embed/i.test(m.id))?.id ?? null;
}

async function probeNow(): Promise<LocalLlm> {
  const envUrl = process.env.LOCAL_LLM_BASE_URL?.trim();
  const envModel = process.env.LOCAL_LLM_MODEL?.trim();
  if (envUrl && isLoopback(envUrl)) {
    return {
      available: true,
      provider: "env",
      baseUrl: envUrl.replace(/\/$/, ""),
      model: envModel || null,
    };
  }

  const ollama = getJson("http://127.0.0.1:11434/api/tags", PROBE_MS)
    .then((raw) => {
      const model = firstModel(raw, "ollama");
      if (!model) throw new Error("no model");
      return {
        available: true,
        provider: "ollama" as const,
        baseUrl: "http://127.0.0.1:11434",
        model,
      };
    });
  const studio = getJson("http://127.0.0.1:1234/v1/models", PROBE_MS)
    .then((raw) => {
      const model = firstModel(raw, "lmstudio");
      if (!model) throw new Error("no model");
      return {
        available: true,
        provider: "lmstudio" as const,
        baseUrl: "http://127.0.0.1:1234",
        model,
      };
    });

  const hits = await Promise.allSettled([ollama, studio]);
  for (const h of hits) {
    if (h.status === "fulfilled") return h.value;
  }
  return { available: false, provider: null, baseUrl: null, model: null };
}

export async function probeLocalLlm(now = Date.now()): Promise<LocalLlm> {
  if (probeMemo && now - probeMemo.at < PROBE_TTL) return probeMemo.value;
  const value = await probeNow();
  probeMemo = { at: now, value };
  return value;
}

/** Test helper. */
export function clearLlmProbe(): void {
  probeMemo = null;
}

export async function completeLocalLlm(prompt: string, llm: LocalLlm): Promise<string | null> {
  if (!llm.available || !llm.baseUrl || !llm.model) return null;
  if (!isLoopback(llm.baseUrl)) return null;

  try {
    if (llm.provider === "ollama") {
      const raw = (await fetch(`${llm.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
        body: JSON.stringify({
          model: llm.model,
          stream: false,
          messages: [{ role: "user", content: prompt }],
          // Ollama's switch for hybrid-reasoning models (Qwen3 et al.); a
          // server or model that doesn't support it ignores the field.
          think: false,
          options: { num_predict: MAX_TOKENS },
        }),
      }).then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })) as { message?: { content?: string } };
      const text = raw.message?.content?.trim();
      return text || null;
    }

    const raw = (await fetch(`${llm.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
      body: JSON.stringify({
        model: llm.model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
        max_tokens: MAX_TOKENS,
        // Qwen3's OpenAI-compatible switch to skip the <think> phase, honoured
        // by vLLM/SGLang and recent llama.cpp builds; an unrecognised extra
        // field is otherwise harmless on a chat-completions endpoint.
        enable_thinking: false,
      }),
    }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })) as { choices?: { message?: { content?: string } }[] };
    const text = raw.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch {
    return null;
  }
}
