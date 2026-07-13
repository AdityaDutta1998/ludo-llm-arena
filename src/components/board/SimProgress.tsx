"use client";

import { COLOR_HEX } from "@/game/constants";
import { useArenaStore } from "@/store/useArenaStore";
import { useSettingsStore } from "@/store/useSettingsStore";

/**
 * The Instant-mode view: all games run in parallel with no animation, so we show
 * a compact per-game progress panel instead of a single animated board.
 */
export function SimProgress() {
  const simProgress = useArenaStore((s) => s.simProgress);
  const { seriesLength, slots } = useSettingsStore();

  const games = Array.from({ length: seriesLength }, (_, i) => i);
  const allDone = games.every((i) => simProgress[i]?.done);

  return (
    <div className="rounded-lg border border-neutral-700 bg-neutral-900 p-4">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-medium text-neutral-200">
          Simulating {seriesLength} game{seriesLength > 1 ? "s" : ""} in parallel
        </h2>
        {!allDone && (
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-600 border-t-blue-500" />
        )}
      </div>

      <div className="space-y-2">
        {games.map((i) => {
          const p = simProgress[i];
          const done = p?.done;
          const winnerColor = p?.winner;
          return (
            <div
              key={i}
              className="flex items-center gap-3 rounded border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm"
            >
              <span className="w-16 text-neutral-400">Game {i + 1}</span>
              <span className="flex-1 text-neutral-300">
                {p ? `${p.turns} turns` : "queued…"}
              </span>
              {done && winnerColor ? (
                <span className="flex items-center gap-1.5 text-xs text-neutral-200">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: COLOR_HEX[winnerColor] }}
                  />
                  {slots[winnerColor]?.label ?? winnerColor} won
                </span>
              ) : (
                <span className="text-xs text-blue-400">running…</span>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-neutral-500">
        Games run concurrently to finish faster. The full board replay and every
        model&apos;s reasoning are captured and shown in the summary.
      </p>
    </div>
  );
}
