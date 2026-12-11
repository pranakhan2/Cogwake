// A small seeded random number generator (mulberry32). The simulation must
// be deterministic, so it uses this instead of Math.random: the same seed
// always yields the same sequence.

export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    // Force to an unsigned 32-bit integer so any number is an acceptable seed.
    this.state = seed >>> 0;
  }

  /** The internal state, to store in GameState.randomState and resume from later. */
  currentState(): number {
    return this.state;
  }

  /** A fraction in [0, 1). */
  nextFraction(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  /** A whole number from 0 up to but not including `exclusiveLimit`. */
  nextIntegerBelow(exclusiveLimit: number): number {
    return Math.floor(this.nextFraction() * exclusiveLimit);
  }

  /** A number between `minimum` (inclusive) and `maximum` (exclusive). */
  nextBetween(minimum: number, maximum: number): number {
    return minimum + this.nextFraction() * (maximum - minimum);
  }

  /** One element of a non-empty list, chosen evenly. */
  pickFrom<Item>(items: readonly Item[]): Item {
    const item = items[this.nextIntegerBelow(items.length)];
    if (item === undefined) {
      throw new Error('Cannot pick from an empty list');
    }
    return item;
  }
}
