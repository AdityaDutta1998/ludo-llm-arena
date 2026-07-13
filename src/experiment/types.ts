/**
 * Data model for an experiment run: per-turn logs up to a whole series, plus
 * the aggregated per-model statistics that feed the summary and the blog export.
 */

import type { GameState, PlayerColor } from "@/game/types";

export type SeriesLength = 1 | 3 | 5;

/** One player slot: a colour bound to a chosen model for the whole series. */
export interface PlayerSlot {
  color: PlayerColor;
  catalogId: string;
  label: string;
  /** Optional per-session key override (in memory only; never persisted). */
  keyOverride?: string;
}

export interface ExperimentConfig {
  slots: PlayerSlot[];
  seriesLength: SeriesLength;
  /** Base seed; per-game seeds derive from it for reproducibility. */
  seed: number;
  /** Share one dice sequence across seats so luck is identical (fairness). */
  pairedDice: boolean;
}

/** A single recorded turn (one applied move). */
export interface TurnLog {
  gameIndex: number;
  turnNumber: number;
  color: PlayerColor;
  catalogId: string;
  label: string;
  roll: number;
  legalMoveIds: string[];
  chosenMoveId: string;
  reasoning: string;
  valid: boolean;
  fallback: boolean;
  attempts: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  error?: string;
  /** Opponent token ids captured by this move. */
  capturedTokens: string[];
  /** This move brought one of the player's own tokens home. */
  finishedToken: boolean;
  /** True if this was the only legal move (auto-played, no LLM call made). */
  forced: boolean;
}

export interface GameResult {
  gameIndex: number;
  seed: number;
  turnOrder: PlayerColor[];
  /** Finish order, 1st to 4th. */
  placements: PlayerColor[];
  winner: PlayerColor;
  turns: TurnLog[];
  totalTurns: number;
  /** Whether the game was cut off by the maxTurns safeguard. */
  truncated: boolean;
}

/** Aggregated statistics for one slot (colour + model) across the series. */
export interface ModelStats {
  color: PlayerColor;
  catalogId: string;
  label: string;
  gamesPlayed: number;
  wins: number;
  /** Finish positions across games (1..4). */
  finishPositions: number[];
  avgFinish: number;
  capturesMade: number;
  capturesSuffered: number;
  tokensFinished: number;
  movesTotal: number;
  illegalAttempts: number;
  avgReasoningLength: number;
  inputTokens: number;
  outputTokens: number;
  estCostUsd: number;
  avgLatencyMs: number;
}

export interface SeriesResult {
  config: ExperimentConfig;
  games: GameResult[];
  perModel: ModelStats[];
  /** Slot colour that won the most games (ties broken by avg finish). */
  seriesWinnerColor: PlayerColor;
  startedAt: string;
  finishedAt: string;
  /** Optional LLM-written narrative (filled in by the commentator). */
  narrative?: string;
}

/** Snapshot passed to the UI as the game advances. */
export interface LiveState {
  state: GameState;
  lastTurn?: TurnLog;
  gameIndex: number;
  seriesLength: number;
}
