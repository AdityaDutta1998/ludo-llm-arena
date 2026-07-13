/**
 * Export a finished series as blog-ready Markdown and raw JSON.
 *
 * Security: API key overrides live on the slots in memory only — they are
 * stripped from every exported artifact here so no secret can leak into a file.
 */

import type { ExperimentConfig, SeriesResult } from "./types";

/** Strip secrets (keyOverride) from the config before it ever leaves memory. */
function sanitizeConfig(config: ExperimentConfig): ExperimentConfig {
  return {
    ...config,
    slots: config.slots.map((slot) => ({
      color: slot.color,
      catalogId: slot.catalogId,
      label: slot.label,
    })),
  };
}

export function buildJson(series: SeriesResult): string {
  const safe: SeriesResult = { ...series, config: sanitizeConfig(series.config) };
  return JSON.stringify(safe, null, 2);
}

function statsTable(series: SeriesResult): string {
  const header =
    "| Model | Wins | Avg Finish | Captures (made/suffered) | Tokens Home | Illegal Moves | Est. Cost |";
  const sep = "|---|---|---|---|---|---|---|";
  const rows = [...series.perModel]
    .sort((a, b) => b.wins - a.wins || a.avgFinish - b.avgFinish)
    .map(
      (s) =>
        `| ${s.label} (${s.color}) | ${s.wins} | ${s.avgFinish.toFixed(2)} | ${s.capturesMade}/${s.capturesSuffered} | ${s.tokensFinished} | ${s.illegalAttempts} | $${s.estCostUsd.toFixed(4)} |`,
    );
  return [header, sep, ...rows].join("\n");
}

function gamesSummary(series: SeriesResult): string {
  return series.games
    .map(
      (g) =>
        `- **Game ${g.gameIndex + 1}** (seed ${g.seed}, ${g.totalTurns} turns${
          g.truncated ? ", truncated" : ""
        }): finish order ${g.placements
          .map((c, i) => `${i + 1}. ${labelFor(series, c)}`)
          .join(" → ")}`,
    )
    .join("\n");
}

function labelFor(series: SeriesResult, color: string): string {
  return series.perModel.find((s) => s.color === color)?.label ?? color;
}

/** A few high-signal reasoning quotes (captures, finishes, fallbacks). */
function highlights(series: SeriesResult): string {
  const all = series.games.flatMap((g) => g.turns);
  const picks = all
    .filter(
      (t) =>
        !t.forced &&
        (t.capturedTokens.length > 0 || t.finishedToken || t.fallback),
    )
    .slice(0, 12)
    .map(
      (t) =>
        `> **${t.label}** (game ${t.gameIndex + 1}, roll ${t.roll})${
          t.fallback ? " ⚠️ illegal-move fallback" : ""
        }: "${t.reasoning}"`,
    );
  return picks.length ? picks.join("\n\n") : "_No notable moments recorded._";
}

export function buildMarkdown(series: SeriesResult): string {
  const winner = labelFor(series, series.seriesWinnerColor);
  const parts: string[] = [];
  parts.push(`# Ludo LLM Arena — Series Report`);
  parts.push("");
  parts.push(
    `_${series.config.seriesLength} game(s), seed ${series.config.seed}${
      series.config.pairedDice ? ", paired dice" : ""
    }. Run ${series.startedAt} → ${series.finishedAt}._`,
  );
  parts.push("");
  parts.push(`**Series winner: ${winner}.**`);
  parts.push("");
  parts.push(`## Standings`);
  parts.push(statsTable(series));
  parts.push("");
  if (series.narrative) {
    parts.push(`## Analysis`);
    parts.push(series.narrative);
    parts.push("");
  }
  parts.push(`## Game-by-game`);
  parts.push(gamesSummary(series));
  parts.push("");
  parts.push(`## Reasoning highlights`);
  parts.push(highlights(series));
  parts.push("");
  return parts.join("\n");
}

/** Trigger a browser download of a text artifact (client-only). */
export function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
