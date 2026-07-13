/**
 * The LLM "commentator" pass: one extra call that reads the aggregated stats and
 * a sample of each model's turn-by-turn reasoning, then writes the blog-ready
 * narrative — thinking patterns per model plus the series' turning points.
 */

import { getModelEntry } from "@/ai/registry";
import { proxyComplete } from "@/ai/orchestrator";
import type { CompleteFn } from "@/ai/orchestrator";
import type { ModelStats, SeriesResult, TurnLog } from "./types";

const COMMENTATOR_SYSTEM = `You are a sharp, concise game analyst. Four AI models played a series of Ludo games in an experiment. You are given each model's aggregate statistics and a sample of their turn-by-turn reasoning. Write an engaging, blog-ready analysis (Markdown, ~4-6 short paragraphs).

Cover:
1. A one-line verdict on who played best and why.
2. Each model's distinctive "thinking pattern" (e.g. aggressive/capturing vs. cautious/safe-zone vs. erratic), grounded in their reasoning samples and stats.
3. 1-2 concrete turning points (big captures, blunders, or comebacks).
4. Note any models that produced illegal/invalid moves often (a reliability signal).

Be specific and reference the models by their labels. Do not invent statistics; use only what is provided.`;

/** Choose the most illustrative reasoning lines for a colour (bounded sample). */
function sampleReasoning(turns: TurnLog[], label: string, max = 6): string[] {
  const mine = turns.filter((t) => t.label === label && !t.forced);
  const interesting = mine.filter(
    (t) => t.capturedTokens.length > 0 || t.finishedToken || t.fallback,
  );
  const picks = [...interesting];
  for (const t of mine) {
    if (picks.length >= max) break;
    if (!picks.includes(t)) picks.push(t);
  }
  return picks
    .slice(0, max)
    .map((t) => `(game ${t.gameIndex + 1}, roll ${t.roll}) ${t.reasoning}`);
}

function buildCommentaryPrompt(series: SeriesResult): string {
  const allTurns = series.games.flatMap((g) => g.turns);
  const statsView = series.perModel.map((s: ModelStats) => ({
    model: s.label,
    color: s.color,
    wins: s.wins,
    gamesPlayed: s.gamesPlayed,
    avgFinish: Number(s.avgFinish.toFixed(2)),
    capturesMade: s.capturesMade,
    capturesSuffered: s.capturesSuffered,
    tokensFinished: s.tokensFinished,
    illegalMoveAttempts: s.illegalAttempts,
    avgReasoningChars: Math.round(s.avgReasoningLength),
  }));

  const lines: string[] = [];
  lines.push(`Series length: ${series.config.seriesLength} game(s).`);
  lines.push("AGGREGATE STATS (JSON):");
  lines.push(JSON.stringify(statsView, null, 2));
  lines.push("");
  lines.push("REASONING SAMPLES PER MODEL:");
  for (const s of series.perModel) {
    lines.push(`\n### ${s.label} (${s.color})`);
    for (const r of sampleReasoning(allTurns, s.label)) {
      lines.push(`- ${r}`);
    }
  }
  return lines.join("\n");
}

/** Deterministic fallback narrative when the commentator model is the mock. */
function templatedNarrative(series: SeriesResult): string {
  const ranked = [...series.perModel].sort(
    (a, b) => b.wins - a.wins || a.avgFinish - b.avgFinish,
  );
  const best = ranked[0];
  const lines = [
    `**${best.label}** led the series with ${best.wins} win(s) and an average finish of ${best.avgFinish.toFixed(2)}.`,
    "",
    ...ranked.map(
      (s) =>
        `- **${s.label}** — ${s.wins} win(s), avg finish ${s.avgFinish.toFixed(2)}, ${s.capturesMade} captures made / ${s.capturesSuffered} suffered, ${s.illegalAttempts} illegal-move fallback(s).`,
    ),
    "",
    "_(Generated without an LLM commentator — select a non-mock model to get a written narrative.)_",
  ];
  return lines.join("\n");
}

export async function generateNarrative(
  series: SeriesResult,
  options: {
    catalogId: string;
    keyOverride?: string;
    complete?: CompleteFn;
  },
): Promise<string> {
  const entry = getModelEntry(options.catalogId);
  if (!entry || entry.provider === "mock") {
    return templatedNarrative(series);
  }
  const complete = options.complete ?? proxyComplete;
  try {
    const resp = await complete({
      catalogId: options.catalogId,
      system: COMMENTATOR_SYSTEM,
      user: buildCommentaryPrompt(series),
      keyOverride: options.keyOverride,
    });
    return resp.text.trim() || templatedNarrative(series);
  } catch {
    return templatedNarrative(series);
  }
}
