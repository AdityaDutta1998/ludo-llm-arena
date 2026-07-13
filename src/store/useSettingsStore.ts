"use client";

/**
 * Persisted experiment settings (localStorage). Holds the model assignments,
 * series length, seed, fairness toggle, playback speed, and which model writes
 * the post-game commentary.
 *
 * IMPORTANT: API key overrides are NEVER stored here — they live in memory in
 * the arena store only, so nothing secret is persisted to disk.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlayerColor } from "@/game/types";
import { PLAYER_COLORS } from "@/game/types";
import type { SeriesLength } from "@/experiment/types";

export type Speed = "slow" | "normal" | "instant";

export interface SlotConfig {
  color: PlayerColor;
  catalogId: string;
  label: string;
}

interface SettingsState {
  slots: Record<PlayerColor, SlotConfig>;
  seriesLength: SeriesLength;
  seed: number;
  pairedDice: boolean;
  speed: Speed;
  commentatorCatalogId: string;
  setSlot: (color: PlayerColor, catalogId: string, label: string) => void;
  setSeriesLength: (n: SeriesLength) => void;
  setSeed: (seed: number) => void;
  setPairedDice: (v: boolean) => void;
  setSpeed: (s: Speed) => void;
  setCommentator: (catalogId: string) => void;
}

// Peer-matched, recognizable, cost-sane: each lab's strong mid-flagship (not a
// lightweight Flash/mini tier), so the comparison is close AND won't burn
// credits (Sonnet over Opus; DeepSeek/Gemini are cheap or free).
const DEFAULT_SLOTS: Record<PlayerColor, SlotConfig> = {
  red: { color: "red", catalogId: "anthropic:sonnet-4.6", label: "Claude Sonnet 4.6" },
  green: { color: "green", catalogId: "openai:gpt-4o", label: "GPT-4o" },
  yellow: { color: "yellow", catalogId: "google:gemini-flash", label: "Gemini 3.5 Flash" },
  blue: { color: "blue", catalogId: "openrouter:deepseek-v3.2", label: "DeepSeek V3.2 (OpenRouter)" },
};

const DEFAULT_COMMENTATOR = "anthropic:sonnet-4.6";

// Bump when DEFAULT_SLOTS changes so existing browsers pick up the new lineup
// instead of keeping a stale persisted one.
const SETTINGS_VERSION = 6;

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      slots: DEFAULT_SLOTS,
      seriesLength: 3,
      seed: 12345,
      pairedDice: false,
      speed: "normal",
      commentatorCatalogId: DEFAULT_COMMENTATOR,
      setSlot: (color, catalogId, label) =>
        set((s) => ({
          slots: { ...s.slots, [color]: { color, catalogId, label } },
        })),
      setSeriesLength: (seriesLength) => set({ seriesLength }),
      setSeed: (seed) => set({ seed }),
      setPairedDice: (pairedDice) => set({ pairedDice }),
      setSpeed: (speed) => set({ speed }),
      setCommentator: (commentatorCatalogId) => set({ commentatorCatalogId }),
    }),
    {
      name: "ludo-arena-settings",
      version: SETTINGS_VERSION,
      // On version bump, force the new flagship lineup + commentator while
      // preserving the user's other preferences (seed, speed, series length).
      migrate: (persisted, version) => {
        const prev = (persisted ?? {}) as Partial<SettingsState>;
        if (version < SETTINGS_VERSION) {
          return {
            ...prev,
            slots: DEFAULT_SLOTS,
            commentatorCatalogId: DEFAULT_COMMENTATOR,
          } as SettingsState;
        }
        return prev as SettingsState;
      },
    },
  ),
);

export { PLAYER_COLORS };
