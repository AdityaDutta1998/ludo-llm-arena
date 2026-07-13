import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ProviderAdapter } from "../types";

/**
 * Anthropic (Claude) adapter. Uses the official SDK per project convention.
 * Note: Opus 4.8 / 4.7 reject temperature / top_p / budget_tokens, so we send
 * none of them — the JSON contract is enforced via the prompt + robust parsing.
 */
export const anthropicAdapter: ProviderAdapter = {
  async complete({ model, system, user, apiKey }) {
    const client = new Anthropic({ apiKey });
    const resp = await client.messages.create({
      model,
      max_tokens: 1024,
      system,
      messages: [{ role: "user", content: user }],
    });
    const text = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return {
      text,
      usage: {
        inputTokens: resp.usage.input_tokens,
        outputTokens: resp.usage.output_tokens,
      },
      model: resp.model,
    };
  },
};
