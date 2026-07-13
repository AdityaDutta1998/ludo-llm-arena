import { describe, it, expect } from "vitest";
import { runSeries } from "@/experiment/runner";
import { buildJson, buildMarkdown } from "@/experiment/export";
import type { ExperimentConfig } from "@/experiment/types";

/** A full mock-only series should run end-to-end with no network calls. */
const mockConfig: ExperimentConfig = {
  slots: [
    { color: "red", catalogId: "mock:greedy", label: "Mock Red" },
    { color: "green", catalogId: "mock:greedy", label: "Mock Green" },
    { color: "yellow", catalogId: "mock:greedy", label: "Mock Yellow" },
    { color: "blue", catalogId: "mock:greedy", label: "Mock Blue" },
  ],
  seriesLength: 3,
  seed: 999,
  pairedDice: false,
};

describe("experiment runner (mock)", () => {
  it("runs a best-of-3 mock series to completion", async () => {
    let turns = 0;
    const series = await runSeries(mockConfig, {
      onTurn: () => {
        turns++;
      },
    });
    expect(series.games).toHaveLength(3);
    for (const g of series.games) {
      expect(g.placements).toHaveLength(4);
      expect(g.winner).toBe(g.placements[0]);
    }
    expect(series.perModel).toHaveLength(4);
    const totalWins = series.perModel.reduce((a, m) => a + m.wins, 0);
    expect(totalWins).toBe(3); // exactly one winner per game
    expect(turns).toBeGreaterThan(0);
  });

  it("is reproducible from the same seed", async () => {
    const a = await runSeries(mockConfig);
    const b = await runSeries(mockConfig);
    expect(a.games.map((g) => g.winner)).toEqual(b.games.map((g) => g.winner));
    expect(a.games.map((g) => g.totalTurns)).toEqual(
      b.games.map((g) => g.totalTurns),
    );
  });

  it("rotates the starting seat across games (fairness)", async () => {
    const series = await runSeries(mockConfig);
    expect(series.games[0].turnOrder[0]).toBe("red");
    expect(series.games[1].turnOrder[0]).toBe("green");
    expect(series.games[2].turnOrder[0]).toBe("yellow");
  });

  it("runs games concurrently with the same results as sequential", async () => {
    const seq = await runSeries(mockConfig, {}, { concurrent: false });
    const par = await runSeries(mockConfig, {}, { concurrent: true });
    // Same seeds + deterministic engine → identical outcomes either way.
    expect(par.games.map((g) => g.winner)).toEqual(
      seq.games.map((g) => g.winner),
    );
    expect(par.games).toHaveLength(3);
  });

  it("auto-plays forced moves without calling the LLM", async () => {
    // Non-mock model so the injected complete() would be the only call path.
    let completeCalls = 0;
    // Return a genuinely legal id (parsed from the prompt) so the orchestrator
    // accepts on the first try — one call per decided turn, no retries.
    const complete = async (req: { user: string }) => {
      completeCalls++;
      const id = req.user.match(/id "([^"]+)"/)?.[1] ?? "x";
      return {
        text: JSON.stringify({ chosen_move: id, reasoning: "test" }),
        usage: { inputTokens: 10, outputTokens: 5 },
        model: "m",
      };
    };
    const series = await runSeries(
      {
        ...mockConfig,
        seriesLength: 1,
        slots: mockConfig.slots.map((s) => ({
          ...s,
          catalogId: "openai:gpt-4o",
          label: "GPT-4o",
        })),
      },
      { complete },
    );

    const turns = series.games[0].turns;
    const forced = turns.filter((t) => t.forced);
    const decided = turns.filter((t) => !t.forced);

    // Forced moves happen in a full game, and none of them cost an LLM call.
    expect(forced.length).toBeGreaterThan(0);
    expect(forced.every((t) => t.inputTokens === 0)).toBe(true);
    // The LLM was called exactly for the non-forced (decided) turns.
    expect(completeCalls).toBe(decided.length);
  });

  it("reports per-game progress via onProgress", async () => {
    const done = new Set<number>();
    await runSeries(mockConfig, {
      onProgress: (p) => {
        if (p.done) done.add(p.gameIndex);
      },
    });
    expect([...done].sort()).toEqual([0, 1, 2]);
  });

  it("produces valid Markdown and JSON exports (no secrets)", async () => {
    const series = await runSeries({
      ...mockConfig,
      slots: mockConfig.slots.map((s) => ({ ...s, keyOverride: "sk-secret" })),
    });
    const md = buildMarkdown(series);
    const json = buildJson(series);
    expect(md).toContain("# Ludo LLM Arena");
    expect(md).toContain("Standings");
    // Secrets must never appear in exports.
    expect(json).not.toContain("sk-secret");
    expect(json).not.toContain("keyOverride");
  });
});
