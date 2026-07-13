/**
 * Turn orchestration: turn a board state + legal moves into a chosen move plus
 * the reasoning behind it, robustly handling malformed or illegal model output.
 *
 * The `complete` function is injectable so tests can run without a network and
 * the client can supply the /api/llm-backed implementation.
 */

import type { Move } from "@/game/types";
import type { BoardView } from "@/game/serialize";
import { getModelEntry } from "./registry";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt";
import { parseMoveDecision } from "./schema";
import type { LlmRequest, LlmResponse } from "./types";

export interface TurnDecision {
  chosenMoveId: string;
  reasoning: string;
  /** True if the model returned a legal move id on its own. */
  valid: boolean;
  /** True if we substituted a heuristic move (illegal/malformed/error). */
  fallback: boolean;
  attempts: number;
  latencyMs: number;
  usage: { inputTokens: number; outputTokens: number };
  /** Populated when the call failed entirely. */
  error?: string;
}

export type CompleteFn = (req: LlmRequest) => Promise<LlmResponse>;

/**
 * Pick a reasonable legal move: win > finish > capture > enter home/safe >
 * exit yard > furthest progress. Used by the mock player and as the fallback.
 */
export function pickHeuristicMove(moves: Move[]): Move {
  if (moves.length === 0) throw new Error("pickHeuristicMove: no moves");
  return (
    moves.find((m) => m.flags.winsGame) ??
    moves.find((m) => m.flags.finishesToken) ??
    moves.find((m) => m.flags.captures.length > 0) ??
    moves.find((m) => m.flags.entersHomeColumn) ??
    moves.find((m) => m.flags.landsOnSafeSquare) ??
    moves.find((m) => m.flags.exitsYard) ??
    moves.reduce((best, m) => (m.toProgress > best.toProgress ? m : best))
  );
}

/** localStorage key holding an optional shared secret for a protected deploy. */
export const ARENA_SECRET_STORAGE_KEY = "arena-shared-secret";

function arenaHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const secret = window.localStorage.getItem(ARENA_SECRET_STORAGE_KEY);
  return secret ? { "x-arena-secret": secret } : {};
}

/** Default proxy-backed completion (runs in the browser, hits /api/llm). */
export const proxyComplete: CompleteFn = async (req) => {
  const res = await fetch("/api/llm", {
    method: "POST",
    headers: { "content-type": "application/json", ...arenaHeaders() },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`/api/llm ${res.status}: ${detail.slice(0, 300)}`);
  }
  return (await res.json()) as LlmResponse;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** True if an error looks like a transient rate-limit / overload. */
function isRateLimited(message: string): boolean {
  return /\b(429|rate.?limit|too many requests|overload|503|502)\b/i.test(
    message,
  );
}

/**
 * Wrap a completion with exponential backoff on rate-limit / overload errors.
 * Under parallel games a provider's per-minute cap is easy to brush; retrying
 * (rather than falling back to a heuristic move) keeps the models actually
 * deciding. Non-rate-limit errors are re-thrown immediately.
 */
async function completeWithBackoff(
  complete: CompleteFn,
  req: LlmRequest,
  maxAttempts = 4,
): Promise<LlmResponse> {
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await complete(req);
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (!isRateLimited(msg) || i === maxAttempts - 1) throw e;
      await sleep(1000 * 2 ** i + Math.floor((i + 1) * 250)); // 1s, 2.25s, 4.5s
    }
  }
  throw lastErr;
}

export async function decideTurn(params: {
  catalogId: string;
  view: BoardView;
  legalMoves: Move[];
  keyOverride?: string;
  complete?: CompleteFn;
  maxRetries?: number;
}): Promise<TurnDecision> {
  const { catalogId, view, legalMoves, keyOverride } = params;
  const complete = params.complete ?? proxyComplete;
  const maxRetries = params.maxRetries ?? 1;
  const legalIds = new Set(legalMoves.map((m) => m.id));
  const entry = getModelEntry(catalogId);

  const heuristicFallback = (
    reasoning: string,
    extra: Partial<TurnDecision>,
  ): TurnDecision => {
    const pick = pickHeuristicMove(legalMoves);
    return {
      chosenMoveId: pick.id,
      reasoning,
      valid: false,
      fallback: true,
      attempts: 0,
      latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
      ...extra,
    };
  };

  // Local mock player — deterministic, no API call.
  if (entry?.provider === "mock") {
    const pick = pickHeuristicMove(legalMoves);
    const note: string[] = [];
    if (pick.flags.winsGame) note.push("winning move");
    else if (pick.flags.finishesToken) note.push("bringing a token home");
    else if (pick.flags.captures.length) note.push("capturing an opponent");
    else if (pick.flags.exitsYard) note.push("getting a token into play");
    else note.push("advancing my furthest token");
    return {
      chosenMoveId: pick.id,
      reasoning: `Mock heuristic: ${note.join(", ")}.`,
      valid: true,
      fallback: false,
      attempts: 0,
      latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }

  const system = SYSTEM_PROMPT;
  let user = buildUserPrompt(view);
  let lastError: string | undefined;
  let totalIn = 0;
  let totalOut = 0;
  const started = Date.now();

  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    let resp: LlmResponse;
    try {
      resp = await completeWithBackoff(complete, {
        catalogId,
        system,
        user,
        keyOverride,
      });
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      break; // network/provider error — stop retrying, fall back
    }
    totalIn += resp.usage.inputTokens;
    totalOut += resp.usage.outputTokens;

    const decision = parseMoveDecision(resp.text);
    if (decision && legalIds.has(decision.chosen_move)) {
      return {
        chosenMoveId: decision.chosen_move,
        reasoning: decision.reasoning,
        valid: true,
        fallback: false,
        attempts: attempt,
        latencyMs: Date.now() - started,
        usage: { inputTokens: totalIn, outputTokens: totalOut },
      };
    }

    // Build a corrective nudge for the next attempt.
    const ids = legalMoves.map((m) => m.id).join(", ");
    if (!decision) {
      lastError = "unparseable JSON";
      user = `${buildUserPrompt(view)}\n\nYour previous reply was not valid JSON. Reply with ONLY: {"chosen_move": "<id>", "reasoning": "<why>"} using one of: ${ids}`;
    } else {
      lastError = `illegal move id "${decision.chosen_move}"`;
      user = `${buildUserPrompt(view)}\n\n"${decision.chosen_move}" is not a legal move. Choose exactly one of: ${ids}. Reply with JSON only.`;
    }
  }

  return heuristicFallback(
    `Fallback (model ${lastError ?? "failed"}): chose the strongest available legal move.`,
    {
      attempts: maxRetries + 1,
      latencyMs: Date.now() - started,
      usage: { inputTokens: totalIn, outputTokens: totalOut },
      error: lastError,
    },
  );
}
