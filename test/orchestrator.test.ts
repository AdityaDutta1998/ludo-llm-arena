import { describe, it, expect } from "vitest";
import { createInitialState, getLegalMoves } from "@/game";
import { toBoardView } from "@/game/serialize";
import { decideTurn, pickHeuristicMove } from "@/ai/orchestrator";
import type { CompleteFn } from "@/ai/orchestrator";
import type { Move } from "@/game/types";

/** Build a realistic situation: red rolls a 6 with all tokens in the yard. */
function setup() {
  let s = createInitialState(123);
  // Force a 6 by overriding the roll path: just compute legal moves for 6.
  const roll = 6;
  s = { ...s, diceRoll: roll };
  const legalMoves = getLegalMoves(s, roll);
  const view = toBoardView(s, roll);
  return { legalMoves, view };
}

describe("pickHeuristicMove", () => {
  it("prefers a winning move over everything else", () => {
    const moves = [
      { id: "a", flags: { winsGame: false, finishesToken: false, captures: [], entersHomeColumn: false, landsOnSafeSquare: false, exitsYard: true }, toProgress: 0 },
      { id: "b", flags: { winsGame: true, finishesToken: true, captures: [], entersHomeColumn: false, landsOnSafeSquare: false, exitsYard: false }, toProgress: 57 },
    ] as unknown as Move[];
    expect(pickHeuristicMove(moves).id).toBe("b");
  });
});

describe("decideTurn", () => {
  it("accepts a valid model decision", async () => {
    const { legalMoves, view } = setup();
    const target = legalMoves[0].id;
    const complete: CompleteFn = async () => ({
      text: JSON.stringify({ chosen_move: target, reasoning: "Get a token out." }),
      usage: { inputTokens: 100, outputTokens: 20 },
      model: "claude-opus-4-8",
    });
    const d = await decideTurn({
      catalogId: "anthropic:opus-4.8",
      view,
      legalMoves,
      complete,
    });
    expect(d.valid).toBe(true);
    expect(d.fallback).toBe(false);
    expect(d.chosenMoveId).toBe(target);
    expect(d.usage.inputTokens).toBe(100);
  });

  it("retries on malformed JSON then succeeds", async () => {
    const { legalMoves, view } = setup();
    const target = legalMoves[1].id;
    let call = 0;
    const complete: CompleteFn = async () => {
      call++;
      if (call === 1) {
        return { text: "I think I'll move token 1!", usage: { inputTokens: 50, outputTokens: 10 }, model: "m" };
      }
      return {
        text: "```json\n" + JSON.stringify({ chosen_move: target, reasoning: "ok" }) + "\n```",
        usage: { inputTokens: 50, outputTokens: 10 },
        model: "m",
      };
    };
    const d = await decideTurn({ catalogId: "openai:gpt-4o", view, legalMoves, complete, maxRetries: 1 });
    expect(d.valid).toBe(true);
    expect(d.attempts).toBe(2);
    expect(d.chosenMoveId).toBe(target);
  });

  it("falls back to a heuristic move on persistent illegal ids", async () => {
    const { legalMoves, view } = setup();
    const complete: CompleteFn = async () => ({
      text: JSON.stringify({ chosen_move: "not-a-real-id", reasoning: "nope" }),
      usage: { inputTokens: 10, outputTokens: 5 },
      model: "m",
    });
    const d = await decideTurn({ catalogId: "openai:gpt-4o", view, legalMoves, complete, maxRetries: 1 });
    expect(d.valid).toBe(false);
    expect(d.fallback).toBe(true);
    expect(legalMoves.some((m) => m.id === d.chosenMoveId)).toBe(true);
    expect(d.error).toContain("illegal");
  });

  it("falls back when the provider call throws", async () => {
    const { legalMoves, view } = setup();
    const complete: CompleteFn = async () => {
      throw new Error("network down");
    };
    const d = await decideTurn({ catalogId: "openai:gpt-4o", view, legalMoves, complete });
    expect(d.fallback).toBe(true);
    expect(d.error).toContain("network down");
  });

  it("uses a local heuristic for the mock provider without calling complete", async () => {
    const { legalMoves, view } = setup();
    let called = false;
    const complete: CompleteFn = async () => {
      called = true;
      throw new Error("should not be called");
    };
    const d = await decideTurn({ catalogId: "mock:greedy", view, legalMoves, complete });
    expect(called).toBe(false);
    expect(d.valid).toBe(true);
    expect(legalMoves.some((m) => m.id === d.chosenMoveId)).toBe(true);
  });
});
