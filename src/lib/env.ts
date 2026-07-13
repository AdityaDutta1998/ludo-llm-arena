import "server-only";

/**
 * Server-side secret handling. Keys are read ONLY here and passed straight to
 * provider adapters. They are never returned to the client, never logged, and
 * never written into run artifacts.
 */

/** Read a provider key from the environment by its variable name. */
export function readEnvKey(envVar: string): string | undefined {
  if (!envVar) return undefined;
  const value = process.env[envVar];
  return value && value.trim() ? value.trim() : undefined;
}

/**
 * Resolve the key for a request: a per-session override (from the client, kept
 * in memory only) takes precedence; otherwise the configured env var.
 */
export function resolveKey(
  envVar: string,
  keyOverride?: string,
): string | undefined {
  if (keyOverride && keyOverride.trim()) return keyOverride.trim();
  return readEnvKey(envVar);
}

/**
 * Optional shared-secret gate for a DEPLOYED instance, so it can't be used as
 * an open LLM relay. If ARENA_SHARED_SECRET is unset (local dev), always allow.
 */
export function checkSharedSecret(headerValue: string | null): boolean {
  const expected = process.env.ARENA_SHARED_SECRET;
  if (!expected || !expected.trim()) return true; // not configured → open (local)
  return headerValue === expected;
}

/** Redact anything that looks like a key before it could reach a log. */
export function redact(text: string): string {
  return text.replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,})\b/g, "***");
}
