// The sounds of the copper mine: the beam engine nodding over the shaft, and
// a pick ringing on rock with metal in it.

import { bellNote, noisePuff, thump } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** One slow stroke: steam sighs in under the piston, the beam clanks over, and the pump rod drops. */
export const beamEngine: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const sigh = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'lowpass',
    frequency: varied(canvas, 720, 90),
    quality: 0.7,
    attackSeconds: 0.3,
    decaySeconds: 0.55,
    peak: 0.3,
  });
  const beamGoesOver = start + 0.8;
  const clank = bellNote(canvas, canvas.output, varied(canvas, 260, 12), beamGoesOver, 0.07, 0.3);
  const rodDrops = thump(canvas, canvas.output, varied(canvas, 72, 6), beamGoesOver + 0.06, 0.42, 0.3);
  const water = noisePuff(canvas, canvas.output, beamGoesOver + 0.3, {
    colour: 'pink',
    filterType: 'bandpass',
    frequency: varied(canvas, 900, 120),
    quality: 1.8,
    attackSeconds: 0.12,
    decaySeconds: 0.35,
    peak: 0.14,
  });
  return lastOf(sigh, clank, rodDrops, water);
};

/** Stone gives way with a crack and the metal in it sings on for a moment. */
export const copperRing: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const crack = noisePuff(canvas, canvas.output, start, {
    colour: 'white',
    filterType: 'bandpass',
    frequency: varied(canvas, 2100, 250),
    quality: 1.6,
    attackSeconds: 0.001,
    decaySeconds: 0.04,
    peak: 0.4,
  });
  const ring = bellNote(canvas, canvas.output, varied(canvas, 880, 60), start, 0.15, 0.35);
  return lastOf(crack, ring);
};
