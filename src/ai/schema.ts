/**
 * The strict decision schema every model must return each turn.
 *
 * `chosen_move` is the id of the token the model wants to advance (which is also
 * the move id, since one die roll yields at most one destination per token).
 */

import { z } from "zod";

export const MoveDecisionSchema = z.object({
  chosen_move: z
    .string()
    .describe("The id of the token/move to play, exactly as listed in legalMoves."),
  reasoning: z
    .string()
    .max(600)
    .describe("A 1-2 sentence explanation of the strategy behind this move."),
});

export type MoveDecision = z.infer<typeof MoveDecisionSchema>;

/** JSON Schema form for providers that support structured outputs. */
export const MOVE_DECISION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    chosen_move: { type: "string" },
    reasoning: { type: "string" },
  },
  required: ["chosen_move", "reasoning"],
} as const;

/**
 * Best-effort extraction of a MoveDecision from raw model text. Handles models
 * that wrap JSON in prose or markdown fences. Returns null if nothing valid.
 */
export function parseMoveDecision(raw: string): MoveDecision | null {
  const candidates: string[] = [];
  const trimmed = raw.trim();
  candidates.push(trimmed);

  // Strip ```json ... ``` fences.
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());

  // Grab the first {...} object.
  const brace = trimmed.match(/\{[\s\S]*\}/);
  if (brace) candidates.push(brace[0]);

  for (const candidate of candidates) {
    try {
      const parsed = MoveDecisionSchema.safeParse(JSON.parse(candidate));
      if (parsed.success) return parsed.data;
    } catch {
      // try next candidate
    }
  }
  return null;
}
