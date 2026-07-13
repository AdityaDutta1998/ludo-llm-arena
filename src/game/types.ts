/**
 * Core type definitions for the deterministic Ludo engine.
 *
 * The engine is pure and side-effect free: every state transition returns a new
 * `GameState`. Randomness comes only from a seeded PRNG stored inside the state,
 * so a game is fully reproducible from `(seed, turnOrder, rules)`.
 */

/** The four Ludo players, identified by colour. */
export type PlayerColor = "red" | "green" | "yellow" | "blue";

export const PLAYER_COLORS: readonly PlayerColor[] = [
  "red",
  "green",
  "yellow",
  "blue",
] as const;

/**
 * Lifecycle of a single token.
 * - `yard`       : in the home base, not yet on the board (needs a 6 to exit).
 * - `active`     : on the shared 52-square main track.
 * - `homeColumn` : on the player's private 6-square run to the finish.
 * - `finished`   : reached the centre; out of play.
 */
export type TokenState = "yard" | "active" | "homeColumn" | "finished";

/**
 * A token's position is expressed as `progress`, the distance travelled from
 * that player's own entry square:
 *   progress = -1     -> in the yard (TokenState `yard`)
 *   progress = 0..50  -> on the main track (TokenState `active`)
 *   progress = 51..56 -> in the home column (TokenState `homeColumn`)
 *   progress = 57     -> finished (TokenState `finished`)
 *
 * The absolute square (0..51) on the shared board is derived from progress only
 * while a token is `active`; home-column squares are private and never shared.
 */
export interface Token {
  /** Stable id, e.g. "red-0". */
  id: string;
  color: PlayerColor;
  /** 0..3, the token's index within its player. */
  index: number;
  state: TokenState;
  /** Distance from this player's entry square. See interface docs. */
  progress: number;
  /** Shared-board square 0..51 when `active`, otherwise null. */
  absoluteSquare: number | null;
}

/** Configurable rule variations so the engine can model common house rules. */
export interface RulesConfig {
  /** Rolling a 6 grants another turn. */
  extraTurnOnSix: boolean;
  /** Three consecutive 6s in a turn forfeit the whole turn. */
  threeSixesForfeit: boolean;
  /** Exact roll required to land on the final home square (no overshoot). */
  exactFinish: boolean;
  /** Hard cap on turns to guarantee termination of pathological games. */
  maxTurns: number;
}

export const DEFAULT_RULES: RulesConfig = {
  extraTurnOnSix: true,
  threeSixesForfeit: true,
  exactFinish: true,
  maxTurns: 1000,
};

/** A single legal move offered to the current player for the current roll. */
export interface Move {
  /** Stable id used by the LLM to choose this move, e.g. "red-2". */
  id: string;
  tokenId: string;
  color: PlayerColor;
  fromProgress: number;
  toProgress: number;
  /** Human-readable summary fed verbatim to the LLM. */
  description: string;
  /** Move classification flags (also surfaced to the LLM and to analytics). */
  flags: MoveFlags;
}

export interface MoveFlags {
  exitsYard: boolean;
  /** If this move captures, the opponent token ids sent home. */
  captures: string[];
  entersHomeColumn: boolean;
  landsOnSafeSquare: boolean;
  /** This move finishes the token (reaches the centre). */
  finishesToken: boolean;
  /** This move wins the game (all four tokens finished). */
  winsGame: boolean;
}

/** Seeded PRNG state (mulberry32 uses a single 32-bit integer). */
export interface RngState {
  seed: number;
}

/** A complete, serialisable snapshot of a game at one point in time. */
export interface GameState {
  /** Tokens keyed by color, 4 each. */
  tokens: Record<PlayerColor, Token[]>;
  /** Seating/turn order for this game (rotated across a series for fairness). */
  turnOrder: PlayerColor[];
  /** Index into `turnOrder` of the player to act. */
  currentPlayerIndex: number;
  /** The most recent dice roll (1..6), or null before the first roll. */
  diceRoll: number | null;
  /** Count of consecutive 6s the current player has rolled this turn. */
  consecutiveSixes: number;
  /** Finish order; first element finished 1st. */
  placements: PlayerColor[];
  turnNumber: number;
  rng: RngState;
  rules: RulesConfig;
  /** True once all-but-one players have finished (game over). */
  finished: boolean;
  /** The initial seed, retained for logging/replay even as rng advances. */
  initialSeed: number;
}

/** The convenience accessor for the player currently to act. */
export function currentColor(state: GameState): PlayerColor {
  return state.turnOrder[state.currentPlayerIndex];
}
