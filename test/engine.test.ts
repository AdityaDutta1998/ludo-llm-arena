import { describe, it, expect } from "vitest";
import {
  applyMove,
  createInitialState,
  endTurn,
  getLegalMoves,
  isGameOver,
  rollDice,
  finishPosition,
  DEFAULT_RULES,
  FINISH_PROGRESS,
  START_OFFSET,
  type GameState,
  type PlayerColor,
} from "@/game";

/** Force a token into a specific position for targeted scenario tests. */
function placeToken(
  state: GameState,
  tokenId: string,
  patch: Partial<{
    state: "yard" | "active" | "homeColumn" | "finished";
    progress: number;
    absoluteSquare: number | null;
  }>,
): void {
  for (const color of Object.keys(state.tokens) as PlayerColor[]) {
    const t = state.tokens[color].find((tok) => tok.id === tokenId);
    if (t) Object.assign(t, patch);
  }
}

describe("initial state", () => {
  it("starts every token in the yard", () => {
    const s = createInitialState(123);
    for (const color of ["red", "green", "yellow", "blue"] as PlayerColor[]) {
      expect(s.tokens[color]).toHaveLength(4);
      expect(s.tokens[color].every((t) => t.state === "yard")).toBe(true);
    }
    expect(s.finished).toBe(false);
    expect(s.placements).toEqual([]);
  });
});

describe("yard exit rule", () => {
  it("offers no moves when not rolling a 6 and all tokens are in the yard", () => {
    const s = createInitialState(1);
    for (const roll of [1, 2, 3, 4, 5]) {
      expect(getLegalMoves(s, roll)).toHaveLength(0);
    }
  });

  it("lets a token leave the yard onto the start square on a 6", () => {
    const s = createInitialState(1);
    const moves = getLegalMoves(s, 6);
    expect(moves).toHaveLength(4);
    expect(moves.every((m) => m.flags.exitsYard)).toBe(true);
    const after = applyMove(s, moves[0]);
    const tok = after.tokens.red[0];
    expect(tok.state).toBe("active");
    expect(tok.progress).toBe(0);
    expect(tok.absoluteSquare).toBe(START_OFFSET.red);
  });
});

describe("exact finish rule", () => {
  it("rejects moves that would overshoot the centre", () => {
    const s = createInitialState(1);
    placeToken(s, "red-0", { state: "homeColumn", progress: 55, absoluteSquare: null });
    // Need exactly 2 to reach 57; a 3 overshoots and must be illegal.
    expect(getLegalMoves(s, 3)).toHaveLength(0);
    const ok = getLegalMoves(s, 2);
    expect(ok).toHaveLength(1);
    expect(ok[0].flags.finishesToken).toBe(true);
  });

  it("finishes a token on an exact roll", () => {
    const s = createInitialState(1);
    placeToken(s, "red-0", { state: "homeColumn", progress: 55, absoluteSquare: null });
    const [move] = getLegalMoves(s, 2);
    const after = applyMove(s, move);
    expect(after.tokens.red[0].state).toBe("finished");
    expect(after.tokens.red[0].progress).toBe(FINISH_PROGRESS);
  });
});

describe("capture rules", () => {
  it("captures a lone opponent on a non-safe square", () => {
    const s = createInitialState(1);
    // Red token one step before green's token on a non-safe square.
    // Red progress 1 -> absolute 1; put green there.
    placeToken(s, "red-0", { state: "active", progress: 0, absoluteSquare: 0 });
    placeToken(s, "green-0", { state: "active", progress: 0, absoluteSquare: 1 });
    const moves = getLegalMoves(s, 1);
    const redMove = moves.find((m) => m.tokenId === "red-0")!;
    expect(redMove.flags.captures).toContain("green-0");
    const after = applyMove(s, redMove);
    expect(after.tokens.green[0].state).toBe("yard");
    expect(after.tokens.green[0].absoluteSquare).toBeNull();
  });

  it("does not capture on a safe square", () => {
    const s = createInitialState(1);
    // Square 8 is a safe star square. Land a red token there onto a green token.
    placeToken(s, "red-0", { state: "active", progress: 7, absoluteSquare: 7 });
    placeToken(s, "green-0", { state: "active", progress: 8 - START_OFFSET.green, absoluteSquare: 8 });
    const move = getLegalMoves(s, 1).find((m) => m.tokenId === "red-0")!;
    expect(move.flags.landsOnSafeSquare).toBe(true);
    expect(move.flags.captures).toHaveLength(0);
  });

  it("does not capture a protected block of two", () => {
    const s = createInitialState(1);
    placeToken(s, "red-0", { state: "active", progress: 0, absoluteSquare: 0 });
    placeToken(s, "green-0", { state: "active", progress: 0, absoluteSquare: 1 });
    placeToken(s, "green-1", { state: "active", progress: 0, absoluteSquare: 1 });
    const move = getLegalMoves(s, 1).find((m) => m.tokenId === "red-0")!;
    expect(move.flags.captures).toHaveLength(0);
  });
});

describe("turn flow", () => {
  it("grants the same player another turn after a six", () => {
    const s = createInitialState(1);
    const withSix: GameState = { ...s, diceRoll: 6, consecutiveSixes: 1 };
    const next = endTurn(withSix);
    expect(next.currentPlayerIndex).toBe(s.currentPlayerIndex);
    expect(next.diceRoll).toBeNull();
  });

  it("passes to the next player after a non-six", () => {
    const s = createInitialState(1);
    const withThree: GameState = { ...s, diceRoll: 3, consecutiveSixes: 0 };
    const next = endTurn(withThree);
    expect(next.currentPlayerIndex).toBe(1);
  });

  it("flags a forfeit on the third consecutive six", () => {
    let s = createInitialState(1);
    s = { ...s, consecutiveSixes: 2 };
    // Roll until we observe a six to exercise the forfeit path deterministically.
    // Force the streak: simulate a six by setting state then rolling is RNG-based,
    // so assert the rule via consecutiveSixes threshold directly.
    const forced: GameState = { ...s, diceRoll: 6, consecutiveSixes: 3 };
    const next = endTurn(forced);
    // Third six must NOT grant an extra turn — control passes on.
    expect(next.currentPlayerIndex).toBe(1);
    expect(next.consecutiveSixes).toBe(0);
  });

  it("skips players who have already finished", () => {
    const s = createInitialState(1);
    // Mark green (seat 1) as fully finished.
    s.tokens.green.forEach((t) => (t.state = "finished"));
    s.placements.push("green");
    const withThree: GameState = { ...s, diceRoll: 3 };
    const next = endTurn(withThree);
    // Seat 0 -> should skip seat 1 (green) and land on seat 2 (yellow).
    expect(next.turnOrder[next.currentPlayerIndex]).toBe("yellow");
  });
});

describe("determinism", () => {
  it("produces identical dice sequences from the same seed", () => {
    const seq = (seed: number) => {
      let s = createInitialState(seed);
      const rolls: number[] = [];
      for (let i = 0; i < 20; i++) {
        const r = rollDice(s);
        rolls.push(r.roll);
        s = endTurn({ ...r.state, diceRoll: r.roll === 6 ? 1 : r.roll });
      }
      return rolls;
    };
    expect(seq(42)).toEqual(seq(42));
    expect(seq(42)).not.toEqual(seq(43));
  });

  it("dice rolls are always within 1..6", () => {
    let s = createInitialState(99);
    for (let i = 0; i < 500; i++) {
      const r = rollDice(s);
      expect(r.roll).toBeGreaterThanOrEqual(1);
      expect(r.roll).toBeLessThanOrEqual(6);
      s = r.state;
    }
  });
});

describe("full game termination", () => {
  it("a random-legal-move game terminates and yields 4 placements", () => {
    // A simple greedy-random driver to prove the engine reaches a game over.
    let s = createInitialState(7, ["red", "green", "yellow", "blue"], {
      ...DEFAULT_RULES,
      maxTurns: 5000,
    });
    let guard = 0;
    while (!isGameOver(s) && guard < 20000) {
      guard++;
      const { state, roll, forfeit } = rollDice(s);
      s = state;
      if (forfeit) {
        s = endTurn(s);
        continue;
      }
      const moves = getLegalMoves(s, roll);
      if (moves.length === 0) {
        s = endTurn(s);
        continue;
      }
      // Prefer finishing/capturing moves to push the game toward completion.
      const pick =
        moves.find((m) => m.flags.winsGame) ??
        moves.find((m) => m.flags.finishesToken) ??
        moves.find((m) => m.flags.captures.length > 0) ??
        moves.reduce((a, b) => (b.toProgress > a.toProgress ? b : a));
      s = applyMove(s, pick);
      s = endTurn(s);
    }
    expect(isGameOver(s)).toBe(true);
    expect(s.placements).toHaveLength(4);
    expect(finishPosition(s, s.placements[0])).toBe(1);
  });
});
