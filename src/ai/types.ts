/**
 * Shared AI request/response types crossing the client → /api/llm boundary.
 * No secrets appear here; keys are resolved server-side only.
 */

/** What the client sends to the proxy for one model completion. */
export interface LlmRequest {
  /** Catalog id identifying the model + provider + endpoint (see registry). */
  catalogId: string;
  /** System prompt (rules + output contract). */
  system: string;
  /** User prompt (board state + roll + legal moves). */
  user: string;
  /**
   * Optional per-session key override (kept in memory on the client, never
   * persisted). When present, the proxy uses it instead of the env var.
   */
  keyOverride?: string;
}

/** Normalized provider response returned by the proxy. */
export interface LlmResponse {
  /** Raw text content from the model. */
  text: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  /** Upstream model id actually used. */
  model: string;
}

/** Server-side provider adapter signature. */
export interface ProviderAdapter {
  complete(args: {
    model: string;
    system: string;
    user: string;
    apiKey: string;
    baseUrl?: string;
  }): Promise<LlmResponse>;
}
