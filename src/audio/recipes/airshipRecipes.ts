// The airship: slow propellers beating the air, gas let out of the envelope,
// and a small horn, higher and gentler than a steamship's.

import { brassNote } from '../synthesis/instrumentParts';
import { filterNode, gainNode, lastOf, shapedInto, swell } from '../synthesis/soundParts';
import { varied, type SoundCanvas, type SoundRecipe } from '../synthesis/soundRecipe';

const hornHertz = 220;
const bladesHeardInABeat = 4;
const secondsBetweenBlades = 0.4;

/** One breath of filtered noise, swelling and dying away; returns when it ends. */
function breath(canvas: SoundCanvas, colour: 'pink' | 'brown', at: number, seconds: number, peak: number, filterType: BiquadFilterType, hertz: number): number {
  const air = canvas.noise.source(colour, at, at + seconds + 0.1, canvas.random);
  const envelope = shapedInto(canvas, air, canvas.output, filterNode(canvas, filterType, hertz, 0.8));
  return swell(envelope.gain, at, peak, seconds * 0.35, seconds * 0.15, seconds * 0.5);
}

/** Four blades going by, each a soft low whup. */
export const propellerBeat: SoundRecipe = (canvas) => {
  const ends = Array.from({ length: bladesHeardInABeat }, (_unused, blade) =>
    breath(canvas, 'brown', canvas.startTime + blade * secondsBetweenBlades, varied(canvas, 0.26, 0.03), blade % 2 === 0 ? 0.32 : 0.26, 'lowpass', varied(canvas, 240, 30)),
  );
  return lastOf(...ends);
};

/** A long, quiet sigh from the valve on top of the envelope. */
export const gasValve: SoundRecipe = (canvas) => breath(canvas, 'pink', canvas.startTime, varied(canvas, 1.3, 0.2), 0.1, 'bandpass', 1500);

/** Leaving the dock: two short rising notes, as if asking whether anyone minds. */
export const airshipHorn: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const dark = filterNode(canvas, 'lowpass', 1100, 0.6);
  const level = gainNode(canvas, 0.8);
  dark.connect(level);
  level.connect(canvas.output);
  const first = brassNote(canvas, dark, hornHertz, { start, holdSeconds: 0.35, peak: 0.3 });
  const second = brassNote(canvas, dark, hornHertz * 1.25, { start: start + 0.55, holdSeconds: 0.6, peak: 0.32 });
  return lastOf(first, second);
};
