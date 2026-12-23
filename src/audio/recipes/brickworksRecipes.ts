// The sounds of the brickworks: the kiln's fire drawing with a long soft
// roar, and dry bricks clinked one upon another as a stack goes up.

import { noisePuff, woodKnock } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

const cracklesPerDraught = 5;
const bricksPerStack = 3;

/** The draught swells up the chimney and dies away, with a few crackles of coal. */
export const kilnRoar: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const roar = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'lowpass',
    frequency: varied(canvas, 340, 40),
    quality: 0.7,
    attackSeconds: 0.7,
    decaySeconds: 1.3,
    peak: 0.34,
  });
  const crackles = Array.from({ length: cracklesPerDraught }, (_, index) =>
    noisePuff(canvas, canvas.output, start + 0.4 + index * varied(canvas, 0.27, 0.08), {
      colour: 'pink',
      filterType: 'bandpass',
      frequency: varied(canvas, 2100, 500),
      quality: 6,
      attackSeconds: 0.001,
      decaySeconds: 0.025,
      peak: 0.12,
    }),
  );
  return lastOf(roar, ...crackles);
};

/** Three bricks set down in turn: a hard, high knock with a little grit in it. */
export const brickClink: SoundRecipe = (canvas) => {
  const ends: number[] = [];
  let at = canvas.startTime;
  for (let brick = 0; brick < bricksPerStack; brick += 1) {
    ends.push(woodKnock(canvas, canvas.output, varied(canvas, 880, 90), at, 0.2));
    ends.push(
      noisePuff(canvas, canvas.output, at, {
        colour: 'pink',
        filterType: 'bandpass',
        frequency: varied(canvas, 2600, 300),
        quality: 1.6,
        attackSeconds: 0.001,
        decaySeconds: 0.05,
        peak: 0.16,
      }),
    );
    at += varied(canvas, 0.3, 0.05);
  }
  return lastOf(...ends);
};
