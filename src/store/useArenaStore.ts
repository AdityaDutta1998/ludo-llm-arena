"use client";

/**
 * Runtime store: drives a live run, holds the in-flight board state and the
 * rolling reasoning feed, and exposes playback controls (pause/resume/abort).
 *
 * Per-session API key overrides live HERE, in memory only — they are never
 * persisted and never leave the browser except inside a single /api/llm request.
 */

import { create } from "zustand";
import type { PlayerColor } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import { runSeries } from "@/experiment/runner";
import type { GameProgress } from "@/experiment/runner";
import { generateNarrative } from "@/experiment/commentator";
import type {
  ExperimentConfig,
  LiveState,
  PlayerSlot,
  SeriesResult,
  TurnLog,
} from "@/experiment/types";
import { useSettingsStore } from "./useSettingsStore";
import { useLeaderboardStore } from "./useLeaderboardStore";

export type Phase = "config" | "board" | "summary";

interface ArenaState {
  phase: Phase;
  running: boolean;
  paused: boolean;
  aborted: boolean;
  live: LiveState | null;
  reasoningFeed: TurnLog[];
  result: SeriesResult | null;
  narrativeLoading: boolean;
  error: string | null;
  keyOverrides: Partial<Record<PlayerColor, string>>;
  /** True when the current run executes all games in parallel (Instant mode). */
  concurrent: boolean;
  /** Per-game progress counters, used by the parallel simulation view. */
  simProgress: Record<number, GameProgress>;

  setPhase: (phase: Phase) => void;
  setKeyOverride: (color: PlayerColor, key: string) => void;
  start: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  abort: () => void;
  reset: () => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const useArenaStore = create<ArenaState>((set, get) => ({
  phase: "config",
  running: false,
  paused: false,
  aborted: false,
  live: null,
  reasoningFeed: [],
  result: null,
  narrativeLoading: false,
  error: null,
  keyOverrides: {},
  concurrent: false,
  simProgress: {},

  setPhase: (phase) => set({ phase }),
  setKeyOverride: (color, key) =>
    set((s) => ({ keyOverrides: { ...s.keyOverrides, [color]: key } })),

  pause: () => set({ paused: true }),
  resume: () => set({ paused: false }),
  abort: () => set({ aborted: true, paused: false }),

  reset: () =>
    set({
      phase: "config",
      running: false,
      paused: false,
      aborted: false,
      live: null,
      reasoningFeed: [],
      result: null,
      narrativeLoading: false,
      error: null,
      concurrent: false,
      simProgress: {},
    }),

  start: async () => {
    const settings = useSettingsStore.getState();
    const { keyOverrides } = get();
    const slots: PlayerSlot[] = PLAYER_COLORS.map((c) => ({
      color: c,
      catalogId: settings.slots[c].catalogId,
      label: settings.slots[c].label,
      keyOverride: keyOverrides[c] || undefined,
    }));
    const config: ExperimentConfig = {
      slots,
      seriesLength: settings.seriesLength,
      seed: settings.seed,
      pairedDice: settings.pairedDice,
    };

    // Instant → run all games in parallel with no animation (fastest real run).
    // Slow/Normal → run sequentially and animate one board.
    const concurrent = useSettingsStore.getState().speed === "instant";

    set({
      phase: "board",
      running: true,
      paused: false,
      aborted: false,
      live: null,
      reasoningFeed: [],
      result: null,
      error: null,
      narrativeLoading: false,
      concurrent,
      simProgress: {},
    });

    // Pacing + pause + abort, evaluated fresh each turn so the speed toggle and
    // pause button take effect mid-run.
    const pace = async () => {
      while (get().paused && !get().aborted) await sleep(120);
      if (get().aborted) return;
      const speed = useSettingsStore.getState().speed;
      const ms = speed === "slow" ? 700 : speed === "normal" ? 220 : 0;
      if (ms) await sleep(ms);
    };

    const onProgress = (p: GameProgress) =>
      set((s) => ({ simProgress: { ...s.simProgress, [p.gameIndex]: p } }));

    // Parallel games would fight over a single live board, so the concurrent
    // path skips per-turn board/feed updates and reports lightweight counters.
    const hooks = concurrent
      ? { onProgress, isAborted: () => get().aborted }
      : {
          onGameStart: (gameIndex: number, state: LiveState["state"]) =>
            set({
              live: { state, gameIndex, seriesLength: config.seriesLength },
            }),
          onTurn: async (live: LiveState) => {
            set((s) => ({
              live,
              reasoningFeed: live.lastTurn
                ? [...s.reasoningFeed, live.lastTurn].slice(-150)
                : s.reasoningFeed,
            }));
            await pace();
          },
          onProgress,
          isAborted: () => get().aborted,
        };

    try {
      const series = await runSeries(config, hooks, { concurrent });

      useLeaderboardStore.getState().recordSeries(series);
      set({ result: series, running: false, phase: "summary" });
      void get_generateNarrative(series, set, get);
    } catch (e) {
      set({
        running: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  },
}));

/** Kick off the commentator pass and patch the narrative into the result. */
async function get_generateNarrative(
  series: SeriesResult,
  set: (partial: Partial<ArenaState>) => void,
  get: () => ArenaState,
): Promise<void> {
  const settings = useSettingsStore.getState();
  const commentatorColor = PLAYER_COLORS.find(
    (c) => settings.slots[c].catalogId === settings.commentatorCatalogId,
  );
  const keyOverride = commentatorColor
    ? get().keyOverrides[commentatorColor]
    : undefined;

  set({ narrativeLoading: true });
  const narrative = await generateNarrative(series, {
    catalogId: settings.commentatorCatalogId,
    keyOverride,
  });
  const current = get().result;
  if (current === series || current?.startedAt === series.startedAt) {
    set({ result: { ...series, narrative }, narrativeLoading: false });
  } else {
    set({ narrativeLoading: false });
  }
}
