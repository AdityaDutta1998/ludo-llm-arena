/**
 * Client-driven experiment runner.
 *
 * The deterministic engine runs in the browser; each turn we call the
 * orchestrator (which hits /api/llm or the local mock), apply the move, log it,
 * and hand a snapshot to the UI via `onTurn`. Pacing, pause, and animation are
 * the caller's job inside `onTurn` (await a delay there); the runner only checks
 * `isAborted` between turns. This keeps each serverless call to one short turn.
 */

import {
  applyMove,
  createInitialState,
  currentColor,
  endTurn,
  getLegalMoves,
  isGameOver,
  rollDice,
} from "@/game";
import { DEFAULT_RULES, PLAYER_COLORS } from "@/game/types";
import type { GameState, PlayerColor } from "@/game/types";
import { toBoardView } from "@/game/serialize";
import { deriveSeed } from "@/game/rng";
import { decideTurn } from "@/ai/orchestrator";
import type { CompleteFn } from "@/ai/orchestrator";
import { aggregateStats } from "./analysis";
import type {
  ExperimentConfig,
  GameResult,
  LiveState,
  PlayerSlot,
  SeriesResult,
  TurnLog,
} from "./types";

export interface GameProgress {
  gameIndex: number;
  /** Decisions made so far in this game. */
  turns: number;
  done: boolean;
  winner?: PlayerColor;
}

export interface RunHooks {
  onGameStart?(gameIndex: number, state: GameState): void | Promise<void>;
  onTurn?(live: LiveState): void | Promise<void>;
  /** Lightweight per-game counter, safe to use when games run in parallel. */
  onProgress?(progress: GameProgress): void;
  onGameEnd?(result: GameResult): void | Promise<void>;
  isAborted?(): boolean;
  /** Injectable completion (tests / mock); defaults to the proxy. */
  complete?: CompleteFn;
}

/** Rotate the base seating order by `n` so a different player starts each game. */
function rotatedOrder(n: number): PlayerColor[] {
  const base = [...PLAYER_COLORS];
  const k = n % base.length;
  return [...base.slice(k), ...base.slice(0, k)];
}

/** Full 1st-4th ordering, even if the game was truncated before everyone finished. */
function finalPlacements(state: GameState): PlayerColor[] {
  const ranked = [...state.placements];
  const remaining = PLAYER_COLORS.filter((c) => !ranked.includes(c));
  remaining.sort((a, b) => {
    const score = (color: PlayerColor) =>
      state.tokens[color].reduce(
        (sum, t) => sum + (t.state === "finished" ? 1000 : t.progress + 1),
        0,
      );
    return score(b) - score(a);
  });
  return [...ranked, ...remaining];
}

export async function runGame(params: {
  gameIndex: number;
  slots: PlayerSlot[];
  seed: number;
  seriesLength: number;
  hooks: RunHooks;
}): Promise<GameResult> {
  const { gameIndex, slots, seed, seriesLength, hooks } = params;
  const rules = DEFAULT_RULES;
  const turnOrder = rotatedOrder(gameIndex);
  const slotByColor = Object.fromEntries(
    slots.map((s) => [s.color, s]),
  ) as Record<PlayerColor, PlayerSlot>;

  let state = createInitialState(seed, turnOrder, rules);
  const turns: TurnLog[] = [];
  let truncated = false;

  await hooks.onGameStart?.(gameIndex, state);

  while (!isGameOver(state)) {
    if (hooks.isAborted?.()) break;
    if (state.turnNumber > rules.maxTurns) {
      truncated = true;
      break;
    }

    const color = currentColor(state);
    const slot = slotByColor[color];

    const { state: rolled, roll, forfeit } = rollDice(state);
    state = rolled;

    if (forfeit) {
      state = endTurn(state);
      await hooks.onTurn?.({ state, gameIndex, seriesLength });
      continue;
    }

    const legalMoves = getLegalMoves(state, roll);
    if (legalMoves.length === 0) {
      state = endTurn(state);
      await hooks.onTurn?.({ state, gameIndex, seriesLength });
      continue;
    }

    // Forced move: with a single legal option there is nothing to decide, so
    // skip the LLM call entirely (saves cost and time, changes no outcome).
    const forced = legalMoves.length === 1;
    const decision = forced
      ? {
          chosenMoveId: legalMoves[0].id,
          reasoning: "Forced move — only one legal option.",
          valid: true,
          fallback: false,
          attempts: 0,
          latencyMs: 0,
          usage: { inputTokens: 0, outputTokens: 0 },
          error: undefined as string | undefined,
        }
      : await decideTurn({
          catalogId: slot.catalogId,
          view: toBoardView(state, roll),
          legalMoves,
          keyOverride: slot.keyOverride,
          complete: hooks.complete,
        });
    const chosen =
      legalMoves.find((m) => m.id === decision.chosenMoveId) ?? legalMoves[0];

    state = applyMove(state, chosen);

    const log: TurnLog = {
      gameIndex,
      turnNumber: state.turnNumber,
      color,
      catalogId: slot.catalogId,
      label: slot.label,
      roll,
      legalMoveIds: legalMoves.map((m) => m.id),
      chosenMoveId: chosen.id,
      reasoning: decision.reasoning,
      valid: decision.valid,
      fallback: decision.fallback,
      attempts: decision.attempts,
      latencyMs: decision.latencyMs,
      inputTokens: decision.usage.inputTokens,
      outputTokens: decision.usage.outputTokens,
      error: decision.error,
      capturedTokens: chosen.flags.captures,
      finishedToken: chosen.flags.finishesToken,
      forced,
    };
    turns.push(log);

    await hooks.onTurn?.({ state, lastTurn: log, gameIndex, seriesLength });
    hooks.onProgress?.({ gameIndex, turns: turns.length, done: false });
    state = endTurn(state);
  }

  const placements = finalPlacements(state);
  hooks.onProgress?.({
    gameIndex,
    turns: turns.length,
    done: true,
    winner: placements[0],
  });
  const result: GameResult = {
    gameIndex,
    seed,
    turnOrder,
    placements,
    winner: placements[0],
    turns,
    totalTurns: turns.length,
    truncated,
  };
  await hooks.onGameEnd?.(result);
  return result;
}

export async function runSeries(
  config: ExperimentConfig,
  hooks: RunHooks = {},
  opts: { concurrent?: boolean } = {},
): Promise<SeriesResult> {
  const startedAt = new Date().toISOString();
  const seedFor = (i: number) =>
    config.pairedDice ? config.seed : deriveSeed(config.seed, i);
  const indexes = Array.from({ length: config.seriesLength }, (_, i) => i);

  let games: GameResult[];
  if (opts.concurrent) {
    // Games are independent, so run them in parallel to saturate provider
    // throughput. Wall-time drops from sum-of-games to slowest-single-game.
    games = await Promise.all(
      indexes.map((i) =>
        runGame({
          gameIndex: i,
          slots: config.slots,
          seed: seedFor(i),
          seriesLength: config.seriesLength,
          hooks,
        }),
      ),
    );
  } else {
    games = [];
    for (const i of indexes) {
      if (hooks.isAborted?.()) break;
      games.push(
        await runGame({
          gameIndex: i,
          slots: config.slots,
          seed: seedFor(i),
          seriesLength: config.seriesLength,
          hooks,
        }),
      );
    }
  }

  const perModel = aggregateStats(config, games);

  // Series winner: most game wins, ties broken by best average finish.
  const winnerStat = [...perModel].sort(
    (a, b) => b.wins - a.wins || a.avgFinish - b.avgFinish,
  )[0];

  return {
    config,
    games,
    perModel,
    seriesWinnerColor: winnerStat?.color ?? config.slots[0].color,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}
