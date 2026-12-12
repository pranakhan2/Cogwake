// What every synthesized sound is written against. A recipe draws one sound
// into a voice's input from `startTime` on, using only Web Audio nodes it
// creates itself, and says when it has fallen silent. Recipes work the same
// in the live game and in an OfflineAudioContext, which is how the tests and
// the audio preview render them.

import type { NoiseBank } from './noiseBank';

export interface SoundCanvas {
  readonly context: BaseAudioContext;
  /** The voice's input: everything the recipe makes ends here. */
  readonly output: AudioNode;
  readonly startTime: number;
  /** 0 to 1; recipes use it for small variations so repeats never sound identical. */
  readonly random: () => number;
  readonly noise: NoiseBank;
}

/** What the caller knows about this occurrence of a sound. */
export interface SoundDetails {
  /** How strongly: a train's speed, how busy a site is. 0 to 1. */
  readonly intensity: number;
  /** How many: tiles of track laid, the game speed chosen. */
  readonly count: number;
  /** A heavier variant: a train climbing, a loaded cart. */
  readonly heavy: boolean;
}

export const ordinaryDetails: SoundDetails = { intensity: 1, count: 1, heavy: false };

/** Draws the sound and returns how many seconds after `startTime` it ends in silence. */
export type SoundRecipe = (canvas: SoundCanvas, details: SoundDetails) => number;

/** A value spread evenly around `centre` by up to `spread` either way, for gentle variation. */
export function varied(canvas: SoundCanvas, centre: number, spread: number): number {
  return centre + (canvas.random() * 2 - 1) * spread;
}
