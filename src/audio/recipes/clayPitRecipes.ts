// The sounds of the clay pit: the bucket wheel groaning round on its axle,
// and a spadeful of wet clay slapped down.

import { noisePuff, thump, woodKnock } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

const bucketsPerTurn = 4;

/** Bucket after bucket biting in: a low wooden knock, then the suck of clay let go. */
export const bucketWheel: SoundRecipe = (canvas) => {
  const ends: number[] = [];
  let at = canvas.startTime;
  for (let bucket = 0; bucket < bucketsPerTurn; bucket += 1) {
    ends.push(woodKnock(canvas, canvas.output, varied(canvas, 190, 15), at, 0.22));
    ends.push(
      noisePuff(canvas, canvas.output, at + 0.09, {
        colour: 'pink',
        filterType: 'bandpass',
        frequency: varied(canvas, 520, 80),
        quality: 2.2,
        attackSeconds: 0.07,
        decaySeconds: 0.16,
        peak: 0.24,
      }),
    );
    at += varied(canvas, 0.46, 0.03);
  }
  return lastOf(...ends);
};

/** A soft, heavy slap with a little wet spatter after it. */
export const claySlap: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const body = thump(canvas, canvas.output, varied(canvas, 105, 10), start, 0.4, 0.14);
  const slap = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'lowpass',
    frequency: varied(canvas, 1100, 150),
    quality: 0.8,
    attackSeconds: 0.003,
    decaySeconds: 0.09,
    peak: 0.32,
  });
  const spatter = [0.1, 0.16, 0.25].map((delay) =>
    noisePuff(canvas, canvas.output, start + delay, {
      colour: 'pink',
      filterType: 'bandpass',
      frequency: varied(canvas, 1300, 200),
      quality: 5,
      attackSeconds: 0.002,
      decaySeconds: 0.035,
      peak: 0.09,
    }),
  );
  return lastOf(body, slap, ...spatter);
};
