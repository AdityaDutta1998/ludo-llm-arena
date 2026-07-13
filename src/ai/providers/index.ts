import "server-only";
import type { ProviderId } from "../registry";
import type { ProviderAdapter } from "../types";
import { anthropicAdapter } from "./anthropic";
import { googleAdapter } from "./google";
import {
  openaiAdapter,
  openaiCompatibleAdapter,
  openrouterAdapter,
} from "./openaiCompatible";

/** Resolve the server-side adapter for a provider. Mock is handled client-side. */
export function getAdapter(provider: ProviderId): ProviderAdapter {
  switch (provider) {
    case "anthropic":
      return anthropicAdapter;
    case "openai":
      return openaiAdapter;
    case "google":
      return googleAdapter;
    case "openrouter":
      return openrouterAdapter;
    case "openai-compatible":
      return openaiCompatibleAdapter;
    case "mock":
      throw new Error("Mock provider is handled client-side, not via the proxy.");
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }
}
