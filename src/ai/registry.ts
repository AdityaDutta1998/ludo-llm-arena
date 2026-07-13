/**
 * Model catalog — the single source of truth for which models can play.
 *
 * This module is SHARED between client and server and contains NO secrets:
 * - The client uses it to populate model dropdowns.
 * - The server (/api/llm) uses it to resolve which provider, base URL, env var,
 *   and upstream model id a chosen `catalogId` maps to.
 *
 * Routing only through catalog ids (never client-supplied URLs) keeps the proxy
 * from being pointed at arbitrary hosts — it can only ever call the endpoints
 * listed here. Add or edit entries freely; verify third-party model ids against
 * each provider's docs before a real run.
 */

export type ProviderId =
  | "anthropic"
  | "openai"
  | "google"
  | "openai-compatible"
  | "openrouter"
  | "mock";

export interface ModelEntry {
  /** Stable id used by the UI and sent to the proxy, e.g. "anthropic:opus-4.8". */
  catalogId: string;
  /** Display label for dropdowns. */
  label: string;
  provider: ProviderId;
  /** Upstream model id sent to the provider API. */
  model: string;
  /** Environment variable that holds this provider's key (server-side only). */
  envVar: string;
  /** Base URL for OpenAI-compatible providers. */
  baseUrl?: string;
  /** Approx. USD per 1M tokens, for cost estimation. */
  pricing?: { inputPer1M: number; outputPer1M: number };
  /** Short note shown in the UI (e.g. open-weights, frontier). */
  note?: string;
}

export const MODEL_CATALOG: ModelEntry[] = [
  // ── Anthropic (Claude) ─────────────────────────────────────────────────────
  {
    catalogId: "anthropic:opus-4.8",
    label: "Claude Opus 4.8",
    provider: "anthropic",
    model: "claude-opus-4-8",
    envVar: "ANTHROPIC_API_KEY",
    pricing: { inputPer1M: 5, outputPer1M: 25 },
    note: "Anthropic frontier",
  },
  {
    catalogId: "anthropic:sonnet-4.6",
    label: "Claude Sonnet 4.6",
    provider: "anthropic",
    model: "claude-sonnet-4-6",
    envVar: "ANTHROPIC_API_KEY",
    pricing: { inputPer1M: 3, outputPer1M: 15 },
  },
  {
    catalogId: "anthropic:haiku-4.5",
    label: "Claude Haiku 4.5",
    provider: "anthropic",
    model: "claude-haiku-4-5",
    envVar: "ANTHROPIC_API_KEY",
    pricing: { inputPer1M: 1, outputPer1M: 5 },
  },

  // ── OpenAI (GPT) ───────────────────────────────────────────────────────────
  {
    catalogId: "openai:gpt-4o",
    label: "GPT-4o",
    provider: "openai",
    model: "gpt-4o",
    envVar: "OPENAI_API_KEY",
    pricing: { inputPer1M: 2.5, outputPer1M: 10 },
    note: "OpenAI frontier",
  },
  {
    catalogId: "openai:gpt-4o-mini",
    label: "GPT-4o mini",
    provider: "openai",
    model: "gpt-4o-mini",
    envVar: "OPENAI_API_KEY",
    pricing: { inputPer1M: 0.15, outputPer1M: 0.6 },
  },

  // ── Google (Gemini) ────────────────────────────────────────────────────────
  // NOTE: Gemini Pro has very little quota on Google's FREE tier (429s). Enable
  // pay-as-you-go billing in Google AI Studio for it to sustain a full game.
  // `*-latest` are aliases to Google's current models, so they won't 404 when
  // Google retires a dated preview id (which happens often). New API keys can
  // only reach the Gemini 3.x family.
  {
    // Flash is Gemini's FAST, non-reasoning tier — the correct peer to the
    // other three fast chat models here (Sonnet/GPT-4o/DeepSeek-V3.2). ~8s.
    // Pinned to a concrete version (not the -latest alias) so the experiment is
    // reproducible and citeable. `gemini-flash-latest` currently == this.
    catalogId: "google:gemini-flash",
    label: "Gemini 3.5 Flash",
    provider: "google",
    model: "gemini-3.5-flash",
    envVar: "GOOGLE_API_KEY",
    pricing: { inputPer1M: 0.3, outputPer1M: 2.5 },
    note: "Google fast tier",
  },
  {
    // Pro is Gemini's REASONING tier — very slow here (~35-119s/call), so it is
    // impractical for full games. Kept selectable, but not recommended.
    catalogId: "google:gemini-3-pro",
    label: "Gemini 3 Pro (reasoning — very slow)",
    provider: "google",
    model: "gemini-pro-latest",
    envVar: "GOOGLE_API_KEY",
    pricing: { inputPer1M: 2, outputPer1M: 12 },
    note: "Reasoning tier — ~60s/call, needs billing",
  },

  // ── OpenRouter (one key → many models, incl. open weights) ───────────────────
  {
    catalogId: "openrouter:llama-3.1-405b",
    label: "Llama 3.1 405B (OpenRouter)",
    provider: "openrouter",
    model: "meta-llama/llama-3.1-405b-instruct",
    envVar: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
    pricing: { inputPer1M: 3, outputPer1M: 3 },
    note: "Open weights",
  },
  {
    catalogId: "openrouter:deepseek-v3.2",
    label: "DeepSeek V3.2 (OpenRouter)",
    provider: "openrouter",
    model: "deepseek/deepseek-v3.2",
    envVar: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
    pricing: { inputPer1M: 0.28, outputPer1M: 0.42 },
    note: "Open weights — fast & cheap",
  },

  // ── OpenAI-compatible hosts (Mistral / Groq / Together / HF) ─────────────────
  {
    catalogId: "mistral:large",
    label: "Mistral Large",
    provider: "openai-compatible",
    model: "mistral-large-latest",
    envVar: "MISTRAL_API_KEY",
    baseUrl: "https://api.mistral.ai/v1",
    note: "Open ecosystem",
  },
  {
    catalogId: "groq:llama-3.3-70b",
    label: "Llama 3.3 70B (Groq)",
    provider: "openai-compatible",
    model: "llama-3.3-70b-versatile",
    envVar: "GROQ_API_KEY",
    baseUrl: "https://api.groq.com/openai/v1",
    note: "Open weights, fast",
  },
  {
    catalogId: "together:llama-3.1-70b",
    label: "Llama 3.1 70B (Together)",
    provider: "openai-compatible",
    model: "meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo",
    envVar: "TOGETHER_API_KEY",
    baseUrl: "https://api.together.xyz/v1",
    note: "Open weights",
  },

  // ── NVIDIA NIM (build.nvidia.com) ────────────────────────────────────────────
  // One free `nvapi-...` key unlocks many frontier open models, OpenAI-compatible.
  // Great for a zero-cost comparison. IMPORTANT: the `model` strings below are a
  // best-effort template — version numbers move fast. If a call 404s, open the
  // model's card on https://build.nvidia.com and paste its exact model id here.
  {
    catalogId: "nvidia:deepseek",
    label: "DeepSeek V4 (NVIDIA)",
    provider: "openai-compatible",
    model: "deepseek-ai/deepseek-v4-pro",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },
  {
    catalogId: "nvidia:qwen",
    label: "Qwen (NVIDIA)",
    provider: "openai-compatible",
    model: "qwen/qwen3.5-397b-a17b",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },
  {
    catalogId: "nvidia:kimi",
    label: "Kimi K2 (NVIDIA)",
    provider: "openai-compatible",
    model: "moonshotai/kimi-k2.6",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },
  {
    catalogId: "nvidia:glm",
    label: "GLM (NVIDIA)",
    provider: "openai-compatible",
    model: "zhipuai/glm-5.1",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },
  {
    catalogId: "nvidia:minimax",
    label: "MiniMax M3 (NVIDIA)",
    provider: "openai-compatible",
    model: "minimaxai/minimax-m3",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },
  {
    catalogId: "nvidia:llama-405b",
    label: "Llama 3.1 405B (NVIDIA)",
    provider: "openai-compatible",
    model: "meta/llama-3.1-405b-instruct",
    envVar: "NVIDIA_API_KEY",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Free via NVIDIA",
  },

  // ── Mock (local, no API, for tests & free dry runs) ──────────────────────────
  {
    catalogId: "mock:greedy",
    label: "Mock Bot (no API)",
    provider: "mock",
    model: "mock-greedy",
    envVar: "",
    pricing: { inputPer1M: 0, outputPer1M: 0 },
    note: "Deterministic local — no key needed",
  },
];

export function getModelEntry(catalogId: string): ModelEntry | undefined {
  return MODEL_CATALOG.find((m) => m.catalogId === catalogId);
}

/** Estimate USD cost for a token count on a given catalog model. */
export function estimateCost(
  catalogId: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const entry = getModelEntry(catalogId);
  if (!entry?.pricing) return 0;
  return (
    (inputTokens / 1_000_000) * entry.pricing.inputPer1M +
    (outputTokens / 1_000_000) * entry.pricing.outputPer1M
  );
}
