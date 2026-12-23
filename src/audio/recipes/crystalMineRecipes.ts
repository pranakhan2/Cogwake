// The sounds of the crystal mine: a small hammer on something that would
// rather sing than break, and the geared wheel letting the basket down.

import { bellNote, noisePuff } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** The note, its fifth and its octave, each a breath after the last. */
const singingNotes: readonly { readonly ratio: number; readonly delaySeconds: number; readonly peak: number }[] = [
  { ratio: 1, delaySeconds: 0, peak: 0.16 },
  { ratio: 1.5, delaySeconds: 0.05, peak: 0.1 },
  { ratio: 2, delaySeconds: 0.12, peak: 0.07 },
];

/** One light tap, and the whole crystal answers. */
export const crystalTap: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const tap = noisePuff(canvas, canvas.output, start, {
    colour: 'white',
    filterType: 'bandpass',
    frequency: varied(canvas, 3400, 300),
    quality: 2,
    attackSeconds: 0.001,
    decaySeconds: 0.025,
    peak: 0.22,
  });
  const note = varied(canvas, 1180, 70);
  const ringing = singingNotes.map(({ ratio, delaySeconds, peak }) => bellNote(canvas, canvas.output, note * ratio, start + delaySeconds, peak, 0.9));
  return lastOf(tap, ...ringing);
};

const ratchetClicks = 7;
const secondsBetweenClicks = 0.17;

/** The pawl clicking over the wheel's teeth, a little slower at each end. */
export const basketWheel: SoundRecipe = (canvas) => {
  const clicks = Array.from({ length: ratchetClicks }, (_, index) => {
    const fromMiddle = Math.abs(index - (ratchetClicks - 1) / 2) / ratchetClicks;
    return noisePuff(canvas, canvas.output, canvas.startTime + index * secondsBetweenClicks * (1 + fromMiddle * 0.2), {
      colour: 'pink',
      filterType: 'bandpass',
      frequency: varied(canvas, 1500, 160),
      quality: 3,
      attackSeconds: 0.002,
      decaySeconds: 0.045,
      peak: 0.34 - fromMiddle * 0.2,
    });
  });
  return lastOf(...clicks);
};
