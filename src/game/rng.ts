/**
 * Seeded pseudo-random number generator (mulberry32).
 *
 * The engine stores only a 32-bit integer seed in state and advances it
 * functionally, so a whole game replays identically from its initial seed.
 * mulberry32 is tiny, fast, and has good-enough distribution for dice.
 */

import type { RngState } from "./types";

/** Advance the generator once, returning the new state and a float in [0, 1). */
export function nextFloat(rng: RngState): { rng: RngState; value: number } {
  let a = rng.seed | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { rng: { seed: a }, value };
}

/** Roll a fair six-sided die (1..6), returning the advanced rng state. */
export function rollDie(rng: RngState): { rng: RngState; roll: number } {
  const { rng: next, value } = nextFloat(rng);
  return { rng: next, roll: Math.floor(value * 6) + 1 };
}

/** Derive a deterministic child seed from a base seed and a label (for series). */
export function deriveSeed(baseSeed: number, salt: number): number {
  // Mix with a couple of mulberry32 steps so adjacent salts diverge well.
  let s = (baseSeed ^ Math.imul(salt + 1, 0x9e3779b1)) | 0;
  s = (s + 0x6d2b79f5) | 0;
  s = Math.imul(s ^ (s >>> 15), 1 | s);
  return s >>> 0;
}
