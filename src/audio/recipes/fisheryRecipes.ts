// The sounds of a fishery: a winch ratcheting the net in, and the net
// breaking the surface with a splash and a patter of drips.

import { noisePuff, woodKnock } from '../synthesis/instrumentParts';
import { filterNode, lastOf, noise, shapedInto, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** Pawl clicks in one pull on the winch handle. */
const clicksPerPull = 6;

/** A brass pawl dropping into the ratchet: a run of light clicks that slows as the load tells. */
export const winchRatchet: SoundRecipe = (canvas) => {
  const ends: number[] = [];
  let at = canvas.startTime;
  for (let click = 0; click < clicksPerPull; click += 1) {
    ends.push(woodKnock(canvas, canvas.output, varied(canvas, 760, 40), at, 0.13));
    ends.push(
      noisePuff(canvas, canvas.output, at, {
        colour: 'white',
        filterType: 'bandpass',
        frequency: 2900,
        quality: 2,
        attackSeconds: 0.001,
        decaySeconds: 0.025,
        peak: 0.07,
      }),
    );
    at += varied(canvas, 0.11 + click * 0.018, 0.012);
  }
  return lastOf(...ends);
};

/** A soft splash that falls away, then a few scattered drips. */
export const netSplash: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 0.9, 0.12);
  const water = noise(canvas, 'pink', start, start + duration + 0.05);
  const envelope = shapedInto(canvas, water, canvas.output, filterNode(canvas, 'highpass', 350, 0.6), filterNode(canvas, 'lowpass', 2400, 0.7));
  const splashed = swell(envelope.gain, start, 0.3, duration * 0.12, duration * 0.13, duration * 0.75);
  const drips = [0.55, 0.8, 1.15].map((share) =>
    noisePuff(canvas, canvas.output, start + duration * share, {
      colour: 'pink',
      filterType: 'bandpass',
      frequency: varied(canvas, 1500, 250),
      quality: 6,
      attackSeconds: 0.002,
      decaySeconds: 0.05,
      peak: 0.12,
    }),
  );
  return lastOf(splashed, ...drips);
};
