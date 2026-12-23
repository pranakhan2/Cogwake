// The sounds of the coal mine: the winding engine's slow heaves of steam as
// the cage comes up, and a load of coal rattling down the screen.

import { noisePuff, woodKnock } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

const strokesPerLift = 4;
const lumpsPerLoad = 14;

/** Four soft, low strokes of steam, each a little quicker than the last. */
export const windingEngine: SoundRecipe = (canvas) => {
  const ends: number[] = [];
  let at = canvas.startTime;
  for (let stroke = 0; stroke < strokesPerLift; stroke += 1) {
    ends.push(
      noisePuff(canvas, canvas.output, at, {
        colour: 'pink',
        filterType: 'lowpass',
        frequency: varied(canvas, 420, 40),
        quality: 0.8,
        attackSeconds: 0.05,
        decaySeconds: 0.3,
        peak: 0.4,
      }),
    );
    ends.push(woodKnock(canvas, canvas.output, varied(canvas, 130, 8), at + 0.02, 0.18));
    at += 0.52 - stroke * 0.04;
  }
  return lastOf(...ends);
};

/** A scatter of dull knocks, thick at first and thinning out as the last lumps settle. */
export const coalTumble: SoundRecipe = (canvas) => {
  const ends: number[] = [];
  let at = canvas.startTime;
  for (let lump = 0; lump < lumpsPerLoad; lump += 1) {
    const share = lump / lumpsPerLoad;
    ends.push(woodKnock(canvas, canvas.output, varied(canvas, 340 - share * 90, 90), at, 0.16 * (1 - share * 0.5)));
    ends.push(
      noisePuff(canvas, canvas.output, at, {
        colour: 'pink',
        filterType: 'bandpass',
        frequency: varied(canvas, 900, 250),
        quality: 1.4,
        attackSeconds: 0.002,
        decaySeconds: 0.05,
        peak: 0.14 * (1 - share * 0.5),
      }),
    );
    at += varied(canvas, 0.045 + share * 0.09, 0.02);
  }
  return lastOf(...ends);
};
