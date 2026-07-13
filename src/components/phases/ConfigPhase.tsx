"use client";

import { MODEL_CATALOG, getModelEntry } from "@/ai/registry";
import { COLOR_HEX } from "@/game/constants";
import { PLAYER_COLORS } from "@/game/types";
import type { PlayerColor } from "@/game/types";
import { useArenaStore } from "@/store/useArenaStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import type { SeriesLength } from "@/experiment/types";
import { Leaderboard } from "@/components/leaderboard/Leaderboard";

export function ConfigPhase() {
  const settings = useSettingsStore();
  const { keyOverrides, setKeyOverride, start } = useArenaStore();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Ludo LLM Arena</h1>
        <p className="text-sm text-neutral-400">
          Pit four models against each other in a Ludo series and compare how
          they reason. Keys come from <code>.env.local</code> on the server, or
          paste a per-session key below (kept in memory only).
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-300">Players</h2>
        {PLAYER_COLORS.map((color) => (
          <SlotRow
            key={color}
            color={color}
            keyOverride={keyOverrides[color] ?? ""}
            onKey={(v) => setKeyOverride(color, v)}
          />
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-neutral-300">
            Series length
          </label>
          <div className="mt-1 flex gap-2">
            {([1, 3, 5] as SeriesLength[]).map((n) => (
              <button
                key={n}
                onClick={() => settings.setSeriesLength(n)}
                className={`rounded px-3 py-1 text-sm ${
                  settings.seriesLength === n
                    ? "bg-blue-600 text-white"
                    : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                }`}
              >
                {n === 1 ? "Single" : `Best of ${n}`}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-300">
            Playback
          </label>
          <div className="mt-1 flex gap-2">
            {(["slow", "normal", "instant"] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => settings.setSpeed(sp)}
                className={`rounded px-3 py-1 text-sm capitalize ${
                  settings.speed === sp
                    ? "bg-blue-600 text-white"
                    : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
                }`}
              >
                {sp === "instant" ? "Instant (parallel)" : sp}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Instant runs all games at once with no animation — fastest way to a
            result.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-300">
            Commentator (writes the summary)
          </label>
          <ModelSelect
            value={settings.commentatorCatalogId}
            onChange={(catalogId) => settings.setCommentator(catalogId)}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-neutral-300">
            Seed (reproducibility)
          </label>
          <input
            type="number"
            value={settings.seed}
            onChange={(e) => settings.setSeed(Number(e.target.value) || 0)}
            className="mt-1 w-full rounded bg-neutral-800 px-2 py-1 text-sm"
          />
        </div>

        <label className="flex items-center gap-2 self-end text-sm text-neutral-300">
          <input
            type="checkbox"
            checked={settings.pairedDice}
            onChange={(e) => settings.setPairedDice(e.target.checked)}
          />
          Paired dice (same luck each game)
        </label>
      </section>

      <button
        onClick={() => void start()}
        className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-500"
      >
        Start experiment
      </button>

      <Leaderboard />
    </div>
  );
}

function SlotRow({
  color,
  keyOverride,
  onKey,
}: {
  color: PlayerColor;
  keyOverride: string;
  onKey: (v: string) => void;
}) {
  const settings = useSettingsStore();
  const slot = settings.slots[color];
  const entry = getModelEntry(slot.catalogId);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 p-2">
      <span
        className="inline-block h-3 w-3 rounded-full"
        style={{ backgroundColor: COLOR_HEX[color] }}
      />
      <span className="w-14 text-sm capitalize text-neutral-300">{color}</span>
      <ModelSelect
        value={slot.catalogId}
        onChange={(catalogId) => {
          const e = getModelEntry(catalogId);
          settings.setSlot(color, catalogId, e?.label ?? catalogId);
        }}
      />
      <input
        type="password"
        placeholder={`${entry?.envVar || "key"} override (optional)`}
        value={keyOverride}
        onChange={(e) => onKey(e.target.value)}
        className="min-w-[180px] flex-1 rounded bg-neutral-800 px-2 py-1 text-xs"
      />
    </div>
  );
}

function ModelSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (catalogId: string) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded bg-neutral-800 px-2 py-1 text-sm"
    >
      {MODEL_CATALOG.map((m) => (
        <option key={m.catalogId} value={m.catalogId}>
          {m.label}
          {m.note ? ` — ${m.note}` : ""}
        </option>
      ))}
    </select>
  );
}
