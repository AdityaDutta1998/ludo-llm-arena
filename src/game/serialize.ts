/**
 * Serialise a GameState into the compact, LLM-facing JSON board view.
 *
 * This is the exact object handed to a model each turn. It is deliberately
 * minimal and self-describing: the model sees its own tokens, all opponents,
 * which squares are safe, and the enumerated legal moves it must choose from.
 */

import { SAFE_SQUARES } from "./constants";
import { getLegalMoves } from "./moves";
import { currentColor } from "./types";
import type { GameState, Move, PlayerColor } from "./types";
import { PLAYER_COLORS } from "./types";

export interface TokenView {
  id: string;
  state: string;
  /** Distance from this player's entry square (-1 in yard, 57 finished). */
  progress: number;
  /** Shared-board square 0..51 when on the track, else null. */
  square: number | null;
}

export interface MoveView {
  id: string;
  description: string;
  capturesOpponents: string[];
  entersHomeColumn: boolean;
  landsOnSafeSquare: boolean;
  finishesToken: boolean;
  winsGame: boolean;
}

export interface BoardView {
  turnNumber: number;
  currentPlayer: PlayerColor;
  diceRoll: number | null;
  safeSquares: number[];
  yourTokens: TokenView[];
  opponents: Record<string, TokenView[]>;
  placements: PlayerColor[];
  legalMoves: MoveView[];
}

function tokenView(t: {
  id: string;
  state: string;
  progress: number;
  absoluteSquare: number | null;
}): TokenView {
  return {
    id: t.id,
    state: t.state,
    progress: t.progress,
    square: t.absoluteSquare,
  };
}

function moveView(m: Move): MoveView {
  return {
    id: m.id,
    description: m.description,
    capturesOpponents: m.flags.captures,
    entersHomeColumn: m.flags.entersHomeColumn,
    landsOnSafeSquare: m.flags.landsOnSafeSquare,
    finishesToken: m.flags.finishesToken,
    winsGame: m.flags.winsGame,
  };
}

/**
 * Produce the board view for the current player and the given roll. If `roll`
 * is omitted, the state's pending `diceRoll` is used (legal moves require one).
 */
export function toBoardView(state: GameState, roll?: number): BoardView {
  const me = currentColor(state);
  const effectiveRoll = roll ?? state.diceRoll;
  const legalMoves =
    effectiveRoll != null ? getLegalMoves(state, effectiveRoll) : [];

  const opponents: Record<string, TokenView[]> = {};
  for (const color of PLAYER_COLORS) {
    if (color === me) continue;
    opponents[color] = state.tokens[color].map(tokenView);
  }

  return {
    turnNumber: state.turnNumber,
    currentPlayer: me,
    diceRoll: effectiveRoll,
    safeSquares: [...SAFE_SQUARES].sort((a, b) => a - b),
    yourTokens: state.tokens[me].map(tokenView),
    opponents,
    placements: [...state.placements],
    legalMoves: legalMoves.map(moveView),
  };
}
