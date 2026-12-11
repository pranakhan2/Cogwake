// A small deterministic random number source, so a model looks the same
// every time it is built (and every time the viewer is screenshotted).

export interface SeededRandom {
  /** A number in [0, 1). */
  next(): number;
  /** A number in [minimum, maximum). */
  between(minimum: number, maximum: number): number;
  /** A number in [-spread, spread). */
  around(spread: number): number;
}

/** Mulberry32: tiny, fast and good enough for shaping rocks and leaves. */
export function createSeededRandom(seed: number): SeededRandom {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (minimum, maximum) => minimum + (maximum - minimum) * next(),
    around: (spread) => (next() * 2 - 1) * spread,
  };
}
