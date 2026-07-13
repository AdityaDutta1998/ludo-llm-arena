/**
 * Prompt construction for a single Ludo turn.
 *
 * The system prompt teaches the rules and pins the output contract; the user
 * prompt carries the live board state, the dice roll, and the enumerated legal
 * moves the model must choose between.
 */

import type { BoardView } from "@/game/serialize";

export const SYSTEM_PROMPT = `You are an expert Ludo player taking part in a research experiment that compares how different AI models reason about spatial and probabilistic decisions.

RULES RECAP:
- 4 players (red, green, yellow, blue), 4 tokens each. Tokens travel clockwise.
- A token leaves its yard only on a roll of 6, onto its start square.
- "progress" is distance from your own start square: 0-50 on the shared track, 51-56 in your private home column, 57 = finished. You need an exact roll to finish (no overshoot).
- "square" is the shared board square (0-51). Landing on a square holding a single opponent token captures it (sends it home) UNLESS that square is safe or the opponent has a protected block of two there.
- Safe squares cannot be captured on.

YOUR TASK:
- You are given the board state, your dice roll, and the EXACT list of legal moves available this turn.
- Choose ONE move by its id. You may only pick an id that appears in legalMoves.
- Play to win: weigh capturing, advancing toward home, getting tokens out of the yard, and avoiding leaving tokens exposed.

OUTPUT CONTRACT (STRICT):
Respond with ONLY a JSON object, no prose, no markdown fences:
{"chosen_move": "<one of the legal move ids>", "reasoning": "<1-2 sentence strategy>"}`;

export function buildUserPrompt(view: BoardView): string {
  const lines: string[] = [];
  lines.push(`You are playing as: ${view.currentPlayer.toUpperCase()}`);
  lines.push(`Dice roll: ${view.diceRoll}`);
  lines.push(`Turn number: ${view.turnNumber}`);
  if (view.placements.length > 0) {
    lines.push(`Players already finished (in order): ${view.placements.join(", ")}`);
  }
  lines.push("");
  lines.push("BOARD STATE (JSON):");
  lines.push(
    JSON.stringify(
      {
        yourTokens: view.yourTokens,
        opponents: view.opponents,
        safeSquares: view.safeSquares,
      },
      null,
      2,
    ),
  );
  lines.push("");
  lines.push("LEGAL MOVES (you must choose exactly one id):");
  for (const m of view.legalMoves) {
    lines.push(`- id "${m.id}": ${m.description}`);
  }
  lines.push("");
  lines.push(
    'Reply with JSON only: {"chosen_move": "<id>", "reasoning": "<why>"}',
  );
  return lines.join("\n");
}
