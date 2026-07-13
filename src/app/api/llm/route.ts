import { NextResponse } from "next/server";
import { z } from "zod";
import { getModelEntry } from "@/ai/registry";
import { getAdapter } from "@/ai/providers";
import { checkSharedSecret, redact, resolveKey } from "@/lib/env";

/**
 * Stateless LLM proxy — the ONLY secret-bearing component.
 *
 * Flow: validate input → optional shared-secret gate → resolve the model from
 * the catalog (so we only ever call known endpoints, never client-supplied
 * URLs) → resolve the key from env or per-session override → call the provider
 * → return normalized text + usage. Keys never leave the server; errors are
 * redacted before returning.
 */

export const runtime = "nodejs";

const RequestSchema = z.object({
  catalogId: z.string().min(1),
  system: z.string().min(1).max(20000),
  user: z.string().min(1).max(40000),
  keyOverride: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  // Defensive gate for deployed instances (no-op locally).
  if (!checkSharedSecret(req.headers.get("x-arena-secret"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let parsed;
  try {
    parsed = RequestSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const entry = getModelEntry(parsed.catalogId);
  if (!entry) {
    return NextResponse.json({ error: "Unknown model" }, { status: 400 });
  }
  if (entry.provider === "mock") {
    return NextResponse.json(
      { error: "Mock provider runs client-side, not via the proxy." },
      { status: 400 },
    );
  }

  const apiKey = resolveKey(entry.envVar, parsed.keyOverride);
  if (!apiKey) {
    return NextResponse.json(
      {
        error: `No API key available for ${entry.label}. Set ${entry.envVar} in .env.local or provide a key override.`,
      },
      { status: 400 },
    );
  }

  try {
    const adapter = getAdapter(entry.provider);
    const result = await adapter.complete({
      model: entry.model,
      system: parsed.system,
      user: parsed.user,
      apiKey,
      baseUrl: entry.baseUrl,
    });
    return NextResponse.json(result);
  } catch (e) {
    const message = redact(e instanceof Error ? e.message : "Provider call failed");
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
