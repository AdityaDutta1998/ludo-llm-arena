"use client";

import { LudoBoard } from "@/components/board/LudoBoard";
import { ControlBar } from "@/components/board/ControlBar";
import { ReasoningFeed } from "@/components/board/ReasoningFeed";
import { SimProgress } from "@/components/board/SimProgress";
import { COLOR_HEX } from "@/game/constants";
import { PLAYER_COLORS } from "@/game/types";
import { useArenaStore } from "@/store/useArenaStore";
import { useSettingsStore } from "@/store/useSettingsStore";

export function BoardPhase() {
  const { live, error, reset, concurrent } = useArenaStore();
  const slots = useSettingsStore((s) => s.slots);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
      <ControlBar />

      {error && (
        <div className="rounded border border-red-800 bg-red-950 p-3 text-sm text-red-200">
          {error}
          <button onClick={reset} className="ml-3 underline">
            Back to setup
          </button>
        </div>
      )}

      {concurrent && <SimProgress />}

      {!concurrent && (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div className="flex flex-col items-center gap-3">
          {live ? (
            <LudoBoard state={live.state} />
          ) : (
            <div className="flex aspect-square w-full max-w-[560px] items-center justify-center rounded-lg border border-neutral-700 text-neutral-500">
              Preparing board…
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3 text-xs">
            {PLAYER_COLORS.map((c) => (
              <div key={c} className="flex items-center gap-1">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: COLOR_HEX[c] }}
                />
                <span className="text-neutral-300">{slots[c].label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="h-[480px] lg:h-auto">
          <ReasoningFeed />
        </div>
      </div>
      )}
    </div>
  );
}
