/**
 * Board constants for the Ludo engine and renderer.
 *
 * Two layers live here:
 *   1. LOGICAL constants used by the pure engine (track length, start offsets,
 *      safe squares, progress milestones). These define the rules.
 *   2. GEOMETRY tables used only by the UI to place cells on a 15x15 grid.
 *      The engine never reads these, so visual tweaks can't break the rules.
 */

import type { PlayerColor } from "./types";

// ── Logical constants ────────────────────────────────────────────────────────

/** Number of squares on the shared main track (absolute squares 0..51). */
export const MAIN_TRACK_LENGTH = 52;

/** Each player's entry square as an absolute main-track index. 13 apart. */
export const START_OFFSET: Record<PlayerColor, number> = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/**
 * Progress milestones (distance from a player's own entry square):
 *   0..50  -> on main track
 *   51..56 -> home column (6 private squares)
 *   57     -> finished (centre)
 */
export const LAST_MAIN_TRACK_PROGRESS = 50;
export const HOME_COLUMN_START_PROGRESS = 51;
export const HOME_COLUMN_LENGTH = 6;
export const FINISH_PROGRESS = 57;

/** Tokens per player. */
export const TOKENS_PER_PLAYER = 4;

/**
 * Absolute squares that are safe (no captures): the four coloured start squares
 * plus the four star squares, each 8 ahead of a start. {0,8,13,21,26,34,39,47}.
 */
export const SAFE_SQUARES: ReadonlySet<number> = new Set([
  0, 8, 13, 21, 26, 34, 39, 47,
]);

/** Convert a player's progress on the main track to an absolute board square. */
export function progressToAbsolute(color: PlayerColor, progress: number): number {
  return (START_OFFSET[color] + progress) % MAIN_TRACK_LENGTH;
}

// ── Geometry tables (UI only) ────────────────────────────────────────────────

export type Cell = readonly [row: number, col: number];

/** The 15x15 grid is the standard Ludo board dimension. */
export const GRID_SIZE = 15;

/** Centre cell (the finish target for every player). */
export const CENTER_CELL: Cell = [7, 7];

/**
 * The 52 main-track cells as [row, col] on the 15x15 grid, index 0 == red's
 * start square, ordered clockwise (the direction of travel). Verified to be a
 * contiguous ring that returns to the start.
 */
export const TRACK_CELLS: readonly Cell[] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], // 0-4
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], // 5-9
  [0, 6], [0, 7], [0, 8], // 10-12
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], // 13-17
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], // 18-23
  [7, 14], [8, 14], // 24-25
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], // 26-30
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], // 31-36
  [14, 7], [14, 6], // 37-38
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], // 39-43
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], // 44-49
  [7, 0], [6, 0], // 50-51
];

/** The 6 home-column cells per player, ordered from board edge to centre. */
export const HOME_COLUMN_CELLS: Record<PlayerColor, readonly Cell[]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
};

/** The 4 yard (base) cells per player where idle tokens rest. */
export const YARD_CELLS: Record<PlayerColor, readonly Cell[]> = {
  red: [[1, 1], [1, 4], [4, 1], [4, 4]],
  green: [[1, 10], [1, 13], [4, 10], [4, 13]],
  yellow: [[10, 10], [10, 13], [13, 10], [13, 13]],
  blue: [[10, 1], [10, 4], [13, 1], [13, 4]],
};

/** Hex/display colours per player for the renderer. */
export const COLOR_HEX: Record<PlayerColor, string> = {
  red: "#ef4444",
  green: "#22c55e",
  yellow: "#eab308",
  blue: "#3b82f6",
};
