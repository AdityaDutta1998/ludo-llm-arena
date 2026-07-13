/**
 * The deterministic Ludo engine: pure state transitions only.
 *
 * Usage by the runner:
 *   let s = createInitialState(seed, order, rules);
 *   while (!isGameOver(s) && s.turnNumber <= rules.maxTurns) {
 *     const { state, roll, forfeit } = rollDice(s); s = state;
 *     if (forfeit) { s = endTurn(s); continue; }
 *     const moves = getLegalMoves(s, roll);
 *     if (moves.length === 0) { s = endTurn(s); continue; }
 *     s = applyMove(s, chooseSomehow(moves));   // LLM picks
 *     s = endTurn(s);
 *   }
 */

import {
  FINISH_PROGRESS,
  HOME_COLUMN_START_PROGRESS,
  LAST_MAIN_TRACK_PROGRESS,
  START_OFFSET,
  TOKENS_PER_PLAYER,
  progressToAbsolute,
} from "./constants";
import { rollDie } from "./rng";
import { currentColor } from "./types";
import type {
  GameState,
  Move,
  PlayerColor,
  RulesConfig,
  Token,
} from "./types";
import { DEFAULT_RULES, PLAYER_COLORS } from "./types";

/** Deep-clone the mutable parts of a state so transitions stay pure. */
function cloneState(state: GameState): GameState {
  const tokens = {} as Record<PlayerColor, Token[]>;
  for (const color of PLAYER_COLORS) {
    tokens[color] = state.tokens[color].map((t) => ({ ...t }));
  }
  return {
    ...state,
    tokens,
    turnOrder: [...state.turnOrder],
    placements: [...state.placements],
    rng: { ...state.rng },
    rules: { ...state.rules },
  };
}

/** Build a fresh game with every token in its yard. */
export function createInitialState(
  seed: number,
  turnOrder: PlayerColor[] = [...PLAYER_COLORS],
  rules: RulesConfig = DEFAULT_RULES,
): GameState {
  const tokens = {} as Record<PlayerColor, Token[]>;
  for (const color of PLAYER_COLORS) {
    tokens[color] = Array.from({ length: TOKENS_PER_PLAYER }, (_, i) => ({
      id: `${color}-${i}`,
      color,
      index: i,
      state: "yard" as const,
      progress: -1,
      absoluteSquare: null,
    }));
  }
  return {
    tokens,
    turnOrder,
    currentPlayerIndex: 0,
    diceRoll: null,
    consecutiveSixes: 0,
    placements: [],
    turnNumber: 1,
    rng: { seed: seed | 0 },
    rules,
    finished: false,
    initialSeed: seed | 0,
  };
}

/** True once a player has all four tokens finished. */
function hasFinishedAll(state: GameState, color: PlayerColor): boolean {
  return state.tokens[color].every((t) => t.state === "finished");
}

/**
 * Roll the die for the current player. Updates the consecutive-six counter and
 * reports a `forfeit` when the third consecutive six is rolled.
 */
export function rollDice(state: GameState): {
  state: GameState;
  roll: number;
  forfeit: boolean;
} {
  const next = cloneState(state);
  const { rng, roll } = rollDie(state.rng);
  next.rng = rng;
  next.diceRoll = roll;
  next.consecutiveSixes = roll === 6 ? state.consecutiveSixes + 1 : 0;
  const forfeit =
    state.rules.threeSixesForfeit && next.consecutiveSixes >= 3;
  return { state: next, roll, forfeit };
}

function findToken(state: GameState, tokenId: string): Token | undefined {
  for (const color of PLAYER_COLORS) {
    const t = state.tokens[color].find((tok) => tok.id === tokenId);
    if (t) return t;
  }
  return undefined;
}

/**
 * Apply a chosen move: relocate the mover's token, send captured tokens home,
 * record finishes/placements, and detect game over. Does NOT advance the turn —
 * call `endTurn` next.
 */
export function applyMove(state: GameState, move: Move): GameState {
  const next = cloneState(state);
  const mover = next.tokens[move.color].find((t) => t.id === move.tokenId);
  if (!mover) throw new Error(`applyMove: unknown token ${move.tokenId}`);

  // Send captured opponents back to their yard.
  for (const capturedId of move.flags.captures) {
    const victim = findTokenIn(next, capturedId);
    if (victim) {
      victim.state = "yard";
      victim.progress = -1;
      victim.absoluteSquare = null;
    }
  }

  // Relocate the mover.
  mover.progress = move.toProgress;
  if (move.toProgress === FINISH_PROGRESS) {
    mover.state = "finished";
    mover.absoluteSquare = null;
  } else if (move.toProgress >= HOME_COLUMN_START_PROGRESS) {
    mover.state = "homeColumn";
    mover.absoluteSquare = null;
  } else {
    mover.state = "active";
    mover.absoluteSquare =
      move.toProgress <= LAST_MAIN_TRACK_PROGRESS
        ? progressToAbsolute(move.color, move.toProgress)
        : null;
    if (move.flags.exitsYard) {
      mover.absoluteSquare = START_OFFSET[move.color];
    }
  }

  // Record a finished player (first time all four reach the centre).
  if (
    hasFinishedAll(next, move.color) &&
    !next.placements.includes(move.color)
  ) {
    next.placements.push(move.color);
  }

  // Game over once only one player remains unfinished.
  const unfinished = next.turnOrder.filter((c) => !next.placements.includes(c));
  if (unfinished.length <= 1) {
    for (const c of unfinished) {
      if (!next.placements.includes(c)) next.placements.push(c);
    }
    next.finished = true;
  }

  return next;
}

function findTokenIn(state: GameState, tokenId: string): Token | undefined {
  return findToken(state, tokenId);
}

/**
 * Advance to the next player's turn. The same player rolls again after a
 * (non-forfeiting) six; otherwise control passes to the next player who still
 * has unfinished tokens. Always clears the pending roll and bumps the counter.
 */
export function endTurn(state: GameState): GameState {
  if (state.finished) return state;
  const next = cloneState(state);
  const rolledSix = next.diceRoll === 6;
  const grantsExtraTurn =
    rolledSix &&
    next.rules.extraTurnOnSix &&
    next.consecutiveSixes < 3 &&
    !hasFinishedAll(next, currentColor(next));

  next.turnNumber += 1;
  next.diceRoll = null;

  if (grantsExtraTurn) {
    // Same player acts again; keep the six-streak alive.
    return next;
  }

  next.consecutiveSixes = 0;
  // Find the next seat with unfinished tokens.
  const n = next.turnOrder.length;
  for (let step = 1; step <= n; step++) {
    const idx = (next.currentPlayerIndex + step) % n;
    if (!hasFinishedAll(next, next.turnOrder[idx])) {
      next.currentPlayerIndex = idx;
      break;
    }
  }
  return next;
}

export function isGameOver(state: GameState): boolean {
  return state.finished;
}

/** Final placement order (1st..4th). Valid once the game is over. */
export function getPlacements(state: GameState): PlayerColor[] {
  return [...state.placements];
}

/** The 1-based finish position of a player (1..4). */
export function finishPosition(
  state: GameState,
  color: PlayerColor,
): number | null {
  const idx = state.placements.indexOf(color);
  return idx === -1 ? null : idx + 1;
}
