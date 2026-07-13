import "server-only";
import type { ProviderAdapter } from "../types";

/**
 * Google Gemini adapter (Generative Language REST API). The key goes in the
 * query string per Google's API; it is read from server env and never logged.
 */
export const googleAdapter: ProviderAdapter = {
  async complete({ model, system, user, apiKey }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey,
    )}`;
    const generationConfig: Record<string, unknown> = {
      responseMimeType: "application/json",
      maxOutputTokens: 1024,
    };
    // Flash is a fast, non-reasoning tier: minimize "thinking" tokens so it
    // stays quick and cheap and behaves like the other chat models here. Only
    // applied to Flash — reasoning-tier (Pro) models may reject a 0 budget.
    if (model.includes("flash")) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig,
    };
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Gemini ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = await res.json();
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text: string = parts.map((p: { text?: string }) => p.text ?? "").join("");
    return {
      text,
      usage: {
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
      },
      // Prefer the concrete resolved version (e.g. an alias → gemini-3.5-flash).
      model: data.modelVersion ?? model,
    };
  },
};
