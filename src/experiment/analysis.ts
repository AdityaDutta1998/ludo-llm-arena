/**
 * Deterministic aggregation of per-model statistics from a finished (or partial)
 * series. These hard numbers anchor the summary and the blog export; the LLM
 * commentator adds the narrative on top.
 */

import type { PlayerColor } from "@/game/types";
import { estimateCost } from "@/ai/registry";
import type {
  ExperimentConfig,
  GameResult,
  ModelStats,
} from "./types";

function colorOf(tokenId: string): PlayerColor {
  return tokenId.split("-")[0] as PlayerColor;
}

export function aggregateStats(
  config: ExperimentConfig,
  games: GameResult[],
): ModelStats[] {
  const stats = new Map<PlayerColor, ModelStats>();
  for (const slot of config.slots) {
    stats.set(slot.color, {
      color: slot.color,
      catalogId: slot.catalogId,
      label: slot.label,
      gamesPlayed: 0,
      wins: 0,
      finishPositions: [],
      avgFinish: 0,
      capturesMade: 0,
      capturesSuffered: 0,
      tokensFinished: 0,
      movesTotal: 0,
      illegalAttempts: 0,
      avgReasoningLength: 0,
      inputTokens: 0,
      outputTokens: 0,
      estCostUsd: 0,
      avgLatencyMs: 0,
    });
  }

  const reasoningLenSum = new Map<PlayerColor, number>();
  const latencySum = new Map<PlayerColor, number>();
  // Reasoning/latency are only meaningful for real model decisions, so we
  // average them over non-forced (decided) moves.
  const decidedCount = new Map<PlayerColor, number>();

  for (const game of games) {
    // Placements → finish positions and wins.
    game.placements.forEach((color, idx) => {
      const st = stats.get(color);
      if (!st) return;
      st.gamesPlayed += 1;
      st.finishPositions.push(idx + 1);
      if (idx === 0) st.wins += 1;
    });

    for (const turn of game.turns) {
      const st = stats.get(turn.color);
      if (!st) continue;
      st.movesTotal += 1;
      st.capturesMade += turn.capturedTokens.length;
      if (turn.finishedToken) st.tokensFinished += 1;
      if (turn.fallback) st.illegalAttempts += 1;
      st.inputTokens += turn.inputTokens;
      st.outputTokens += turn.outputTokens;
      if (!turn.forced) {
        decidedCount.set(turn.color, (decidedCount.get(turn.color) ?? 0) + 1);
        reasoningLenSum.set(
          turn.color,
          (reasoningLenSum.get(turn.color) ?? 0) + turn.reasoning.length,
        );
        latencySum.set(
          turn.color,
          (latencySum.get(turn.color) ?? 0) + turn.latencyMs,
        );
      }

      // Captures suffered are attributed to each victim's colour.
      for (const victimId of turn.capturedTokens) {
        const victim = stats.get(colorOf(victimId));
        if (victim) victim.capturesSuffered += 1;
      }
    }
  }

  for (const st of stats.values()) {
    st.avgFinish =
      st.finishPositions.length > 0
        ? st.finishPositions.reduce((a, b) => a + b, 0) /
          st.finishPositions.length
        : 0;
    const decided = decidedCount.get(st.color) ?? 0;
    st.avgReasoningLength =
      decided > 0 ? (reasoningLenSum.get(st.color) ?? 0) / decided : 0;
    st.avgLatencyMs =
      decided > 0 ? (latencySum.get(st.color) ?? 0) / decided : 0;
    st.estCostUsd = estimateCost(st.catalogId, st.inputTokens, st.outputTokens);
  }

  return [...stats.values()];
}
