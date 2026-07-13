"use client";

import { useMemo } from "react";
import { COLOR_HEX } from "@/game/constants";
import { useArenaStore } from "@/store/useArenaStore";
import { Leaderboard } from "@/components/leaderboard/Leaderboard";
import { buildJson, buildMarkdown, downloadText } from "@/experiment/export";
import type { ModelStats } from "@/experiment/types";

export function SummaryPhase() {
  const { result, narrativeLoading, reset } = useArenaStore();

  const ranked = useMemo(
    () =>
      result
        ? [...result.perModel].sort(
            (a, b) => b.wins - a.wins || a.avgFinish - b.avgFinish,
          )
        : [],
    [result],
  );

  if (!result) {
    return (
      <div className="p-8 text-center text-neutral-400">
        No results yet.
        <button onClick={reset} className="ml-2 underline">
          Back to setup
        </button>
      </div>
    );
  }

  const maxWins = Math.max(1, ...ranked.map((s) => s.wins));
  const winnerLabel =
    ranked[0]?.label ?? result.seriesWinnerColor;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Series Report</h1>
          <p className="text-sm text-neutral-400">
            Winner: <span className="font-medium text-neutral-200">{winnerLabel}</span>{" "}
            · {result.config.seriesLength} game(s) · seed {result.config.seed}
          </p>
        </div>
        <button
          onClick={reset}
          className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
        >
          Run again
        </button>
      </header>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-neutral-300">Standings</h2>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs text-neutral-400">
              <tr>
                <th className="px-3 py-2">Model</th>
                <th>Wins</th>
                <th>Avg finish</th>
                <th>Captures (m/s)</th>
                <th>Home</th>
                <th>Illegal</th>
                <th>Est. $</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((s) => (
                <StatRow key={s.color} s={s} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-neutral-300">Wins</h2>
        <div className="space-y-1">
          {ranked.map((s) => (
            <div key={s.color} className="flex items-center gap-2 text-xs">
              <span className="w-40 truncate text-neutral-300">{s.label}</span>
              <div className="h-4 flex-1 rounded bg-neutral-800">
                <div
                  className="h-4 rounded"
                  style={{
                    width: `${(s.wins / maxWins) * 100}%`,
                    backgroundColor: COLOR_HEX[s.color],
                  }}
                />
              </div>
              <span className="w-6 text-right text-neutral-400">{s.wins}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-neutral-300">Analysis</h2>
        <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-sm text-neutral-200">
          {narrativeLoading && !result.narrative ? (
            <span className="text-neutral-500">Generating analysis…</span>
          ) : (
            <pre className="whitespace-pre-wrap font-sans">
              {result.narrative ?? "No narrative generated."}
            </pre>
          )}
        </div>
      </section>

      <section className="flex gap-3">
        <button
          onClick={() =>
            downloadText(
              `ludo-series-${result.config.seed}.md`,
              buildMarkdown(result),
              "text/markdown",
            )
          }
          className="rounded bg-neutral-800 px-4 py-2 text-sm hover:bg-neutral-700"
        >
          Export Markdown
        </button>
        <button
          onClick={() =>
            downloadText(
              `ludo-series-${result.config.seed}.json`,
              buildJson(result),
              "application/json",
            )
          }
          className="rounded bg-neutral-800 px-4 py-2 text-sm hover:bg-neutral-700"
        >
          Export JSON
        </button>
      </section>

      <Leaderboard />
    </div>
  );
}

function StatRow({ s }: { s: ModelStats }) {
  return (
    <tr className="border-t border-neutral-800">
      <td className="px-3 py-2">
        <span className="flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: COLOR_HEX[s.color] }}
          />
          {s.label}
        </span>
      </td>
      <td>{s.wins}</td>
      <td>{s.avgFinish.toFixed(2)}</td>
      <td>
        {s.capturesMade}/{s.capturesSuffered}
      </td>
      <td>{s.tokensFinished}</td>
      <td>{s.illegalAttempts}</td>
      <td>${s.estCostUsd.toFixed(4)}</td>
    </tr>
  );
}
