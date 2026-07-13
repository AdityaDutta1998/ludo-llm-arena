"use client";

import { useArenaStore } from "@/store/useArenaStore";
import { useSettingsStore, type Speed } from "@/store/useSettingsStore";

const SPEEDS: { value: Speed; label: string }[] = [
  { value: "slow", label: "Slow" },
  { value: "normal", label: "Normal" },
  { value: "instant", label: "Instant" },
];

export function ControlBar() {
  const { running, paused, pause, resume, abort, live, concurrent } =
    useArenaStore();
  const { speed, setSpeed } = useSettingsStore();

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-neutral-700 bg-neutral-900 p-3">
      <div className="text-sm text-neutral-300">
        {concurrent
          ? "Parallel simulation"
          : live
            ? `Game ${live.gameIndex + 1} of ${live.seriesLength} · turn ${live.state.turnNumber}`
            : "Starting…"}
      </div>

      {!concurrent && (
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-neutral-400">Speed</span>
          {SPEEDS.map((s) => (
            <button
              key={s.value}
              onClick={() => setSpeed(s.value)}
              className={`rounded px-2 py-1 text-xs ${
                speed === s.value
                  ? "bg-blue-600 text-white"
                  : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {running && !concurrent && (
        <>
          {paused ? (
            <button
              onClick={resume}
              className="rounded bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-500"
            >
              Resume
            </button>
          ) : (
            <button
              onClick={pause}
              className="rounded bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-500"
            >
              Pause
            </button>
          )}
          <button
            onClick={abort}
            className="rounded bg-red-700 px-3 py-1 text-xs font-medium text-white hover:bg-red-600"
          >
            Abort
          </button>
        </>
      )}

      {running && concurrent && (
        <button
          onClick={abort}
          className="ml-auto rounded bg-red-700 px-3 py-1 text-xs font-medium text-white hover:bg-red-600"
        >
          Abort
        </button>
      )}
    </div>
  );
}
