"use client";

/**
 * Persistent leaderboard (localStorage). Tracks, per model: games played, wins,
 * and average finish position across every series ever run on this machine.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SeriesResult } from "@/experiment/types";

export interface LeaderboardEntry {
  catalogId: string;
  label: string;
  gamesPlayed: number;
  wins: number;
  /** Sum of finish positions, for computing the average. */
  finishPositionSum: number;
}

interface LeaderboardState {
  entries: Record<string, LeaderboardEntry>;
  recordSeries: (series: SeriesResult) => void;
  reset: () => void;
}

export const useLeaderboardStore = create<LeaderboardState>()(
  persist(
    (set) => ({
      entries: {},
      recordSeries: (series) =>
        set((state) => {
          const entries = { ...state.entries };
          for (const m of series.perModel) {
            const prev =
              entries[m.catalogId] ??
              ({
                catalogId: m.catalogId,
                label: m.label,
                gamesPlayed: 0,
                wins: 0,
                finishPositionSum: 0,
              } satisfies LeaderboardEntry);
            entries[m.catalogId] = {
              catalogId: m.catalogId,
              label: m.label,
              gamesPlayed: prev.gamesPlayed + m.gamesPlayed,
              wins: prev.wins + m.wins,
              finishPositionSum:
                prev.finishPositionSum +
                m.finishPositions.reduce((a, b) => a + b, 0),
            };
          }
          return { entries };
        }),
      reset: () => set({ entries: {} }),
    }),
    { name: "ludo-arena-leaderboard" },
  ),
);

/** Average finish position for an entry (1 = best), or null if no games. */
export function avgFinish(entry: LeaderboardEntry): number | null {
  return entry.gamesPlayed > 0
    ? entry.finishPositionSum / entry.gamesPlayed
    : null;
}
