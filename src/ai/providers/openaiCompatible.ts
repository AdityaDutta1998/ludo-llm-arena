import "server-only";
import type { LlmResponse, ProviderAdapter } from "../types";

/**
 * Adapter for OpenAI and every OpenAI-compatible host (OpenRouter, Mistral,
 * Groq, Together, Hugging Face TGI, ...). The Chat Completions wire format is
 * shared; only the base URL, auth header, and optional JSON-mode differ.
 *
 * `jsonMode` requests `response_format: {type: "json_object"}`. OpenAI and
 * OpenRouter honor it; some compatible hosts 400 on it, so we leave it off for
 * the generic case and rely on the prompt + tolerant parsing instead.
 */
function makeAdapter(opts: {
  defaultBaseUrl: string;
  jsonMode: boolean;
  extraHeaders?: Record<string, string>;
}): ProviderAdapter {
  return {
    async complete({ model, system, user, apiKey, baseUrl }): Promise<LlmResponse> {
      const url = `${baseUrl ?? opts.defaultBaseUrl}/chat/completions`;
      const body: Record<string, unknown> = {
        model,
        max_tokens: 1024,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      };
      if (opts.jsonMode) body.response_format = { type: "json_object" };

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
          ...opts.extraHeaders,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const detail = await res.text();
        throw new Error(`Provider ${res.status}: ${detail.slice(0, 300)}`);
      }
      const data = await res.json();
      const text: string = data.choices?.[0]?.message?.content ?? "";
      return {
        text,
        usage: {
          inputTokens: data.usage?.prompt_tokens ?? 0,
          outputTokens: data.usage?.completion_tokens ?? 0,
        },
        model: data.model ?? model,
      };
    },
  };
}

export const openaiAdapter = makeAdapter({
  defaultBaseUrl: "https://api.openai.com/v1",
  jsonMode: true,
});

export const openrouterAdapter = makeAdapter({
  defaultBaseUrl: "https://openrouter.ai/api/v1",
  jsonMode: true,
  extraHeaders: {
    "HTTP-Referer": "https://ludo-llm-arena.local",
    "X-Title": "Ludo LLM Arena",
  },
});

/** Generic compatible host — JSON mode off for maximum compatibility. */
export const openaiCompatibleAdapter = makeAdapter({
  defaultBaseUrl: "https://api.openai.com/v1",
  jsonMode: false,
});
