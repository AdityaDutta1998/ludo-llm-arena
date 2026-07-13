/**
 * Legal move generation for the current player and dice roll.
 *
 * With a single die, each token has at most one legal destination, so a move is
 * uniquely identified by its token id — which is exactly what the LLM returns as
 * `chosen_move` ("the id of the token it wants to advance").
 */

import {
  FINISH_PROGRESS,
  HOME_COLUMN_START_PROGRESS,
  LAST_MAIN_TRACK_PROGRESS,
  SAFE_SQUARES,
  START_OFFSET,
  progressToAbsolute,
} from "./constants";
import { currentColor } from "./types";
import type { GameState, Move, MoveFlags, PlayerColor, Token } from "./types";

/** All active opponent tokens sitting on a given absolute square. */
function opponentsOnSquare(
  state: GameState,
  mover: PlayerColor,
  square: number,
): Token[] {
  const result: Token[] = [];
  for (const color of Object.keys(state.tokens) as PlayerColor[]) {
    if (color === mover) continue;
    for (const token of state.tokens[color]) {
      if (token.state === "active" && token.absoluteSquare === square) {
        result.push(token);
      }
    }
  }
  return result;
}

/**
 * Which opponent tokens (if any) a landing on `square` would capture.
 * Safe squares never capture; a stack of 2+ same-colour tokens is a protected
 * block and is not captured; lone opponent tokens are sent home.
 */
function capturesAt(
  state: GameState,
  mover: PlayerColor,
  square: number,
): string[] {
  if (SAFE_SQUARES.has(square)) return [];
  const opponents = opponentsOnSquare(state, mover, square);
  const countByColor = new Map<PlayerColor, Token[]>();
  for (const t of opponents) {
    const list = countByColor.get(t.color) ?? [];
    list.push(t);
    countByColor.set(t.color, list);
  }
  const captured: string[] = [];
  for (const list of countByColor.values()) {
    if (list.length === 1) captured.push(list[0].id);
  }
  return captured;
}

function describe(move: Omit<Move, "description">): string {
  const { color, tokenId, fromProgress, toProgress, flags } = move;
  const parts: string[] = [];

  if (flags.exitsYard) {
    const sq = START_OFFSET[color];
    parts.push(`Token ${tokenId} leaves the yard onto start square ${sq}`);
  } else if (toProgress <= LAST_MAIN_TRACK_PROGRESS) {
    const from = progressToAbsolute(color, fromProgress);
    const to = progressToAbsolute(color, toProgress);
    parts.push(`Token ${tokenId} advances along the track from square ${from} to square ${to}`);
  } else if (flags.finishesToken) {
    parts.push(`Token ${tokenId} reaches the centre and finishes`);
  } else {
    const step = toProgress - HOME_COLUMN_START_PROGRESS + 1;
    parts.push(`Token ${tokenId} advances to home-column step ${step} of 6`);
  }

  if (flags.captures.length > 0) {
    parts.push(`capturing ${flags.captures.join(", ")} (sent home)`);
  }
  if (flags.entersHomeColumn && !flags.finishesToken) {
    parts.push("entering its safe home column");
  }
  if (flags.landsOnSafeSquare) {
    parts.push("landing on a safe square");
  }
  if (flags.winsGame) {
    parts.push("WINNING the game");
  }

  return parts.join(", ") + ".";
}

/** Build the move for a single token given the roll, or null if illegal. */
function moveForToken(state: GameState, token: Token, roll: number): Move | null {
  const color = token.color;

  // In the yard: only a 6 lets it out, onto progress 0 (the start square).
  if (token.state === "yard") {
    if (roll !== 6) return null;
    const toProgress = 0;
    const square = START_OFFSET[color];
    const captures = capturesAt(state, color, square);
    const flags: MoveFlags = {
      exitsYard: true,
      captures,
      entersHomeColumn: false,
      landsOnSafeSquare: SAFE_SQUARES.has(square),
      finishesToken: false,
      winsGame: false,
    };
    const partial = {
      id: token.id,
      tokenId: token.id,
      color,
      fromProgress: token.progress,
      toProgress,
      flags,
    };
    return { ...partial, description: describe(partial) };
  }

  if (token.state === "finished") return null;

  // Active or in home column: advance by the roll, never overshooting the centre.
  const toProgress = token.progress + roll;
  if (state.rules.exactFinish && toProgress > FINISH_PROGRESS) return null;

  const finishesToken = toProgress === FINISH_PROGRESS;
  const landsOnMainTrack = toProgress <= LAST_MAIN_TRACK_PROGRESS;
  const entersHomeColumn =
    !finishesToken && toProgress >= HOME_COLUMN_START_PROGRESS;

  let captures: string[] = [];
  let landsOnSafeSquare = false;
  if (landsOnMainTrack) {
    const square = progressToAbsolute(color, toProgress);
    captures = capturesAt(state, color, square);
    landsOnSafeSquare = SAFE_SQUARES.has(square);
  }

  const finishedCount = state.tokens[color].filter(
    (t) => t.state === "finished",
  ).length;
  const winsGame = finishesToken && finishedCount === 3;

  const flags: MoveFlags = {
    exitsYard: false,
    captures,
    entersHomeColumn,
    landsOnSafeSquare,
    finishesToken,
    winsGame,
  };
  const partial = {
    id: token.id,
    tokenId: token.id,
    color,
    fromProgress: token.progress,
    toProgress,
    flags,
  };
  return { ...partial, description: describe(partial) };
}

/** All legal moves for the player to act, given a dice roll (1..6). */
export function getLegalMoves(state: GameState, roll: number): Move[] {
  const color = currentColor(state);
  const moves: Move[] = [];
  for (const token of state.tokens[color]) {
    const move = moveForToken(state, token, roll);
    if (move) moves.push(move);
  }
  return moves;
}
