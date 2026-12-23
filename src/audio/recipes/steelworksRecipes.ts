// The sounds of the steelworks: air roaring up through the converter while
// the sparks fly, and the steam hammer coming down on a hot billet.

import { bellNote, noisePuff, thump } from '../synthesis/instrumentParts';
import { filterNode, lastOf, noise, shapedInto, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

const sparksPerBlow = 9;

/** A breath of air that swells to a soft roar and dies away, with sparks spitting over the top of it. */
export const converterBlow: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 2.2, 0.2);
  const air = noise(canvas, 'pink', start, start + duration + 0.05);
  const mouth = filterNode(canvas, 'bandpass', 320, 0.7);
  mouth.frequency.setValueAtTime(320, start);
  mouth.frequency.exponentialRampToValueAtTime(620, start + duration * 0.55);
  mouth.frequency.exponentialRampToValueAtTime(280, start + duration);
  const roar = shapedInto(canvas, air, canvas.output, mouth, filterNode(canvas, 'lowpass', 1400, 0.5));
  const ends = [swell(roar.gain, start, 0.5, duration * 0.4, duration * 0.2, duration * 0.4)];
  for (let spark = 0; spark < sparksPerBlow; spark += 1) {
    ends.push(
      noisePuff(canvas, canvas.output, start + duration * (0.25 + (0.55 * spark) / sparksPerBlow) + varied(canvas, 0.05, 0.05), {
        colour: 'white',
        filterType: 'bandpass',
        frequency: varied(canvas, 3200, 700),
        quality: 2.5,
        attackSeconds: 0.002,
        decaySeconds: 0.03,
        peak: 0.07,
      }),
    );
  }
  return lastOf(...ends);
};

/** A hiss of steam, a deep thump through the floor, and the dull ring of the billet. */
export const steamHammer: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const force = 0.6 + 0.4 * details.intensity;
  const lift = noisePuff(canvas, canvas.output, start, { colour: 'white', filterType: 'bandpass', frequency: 1900, quality: 0.8, attackSeconds: 0.06, decaySeconds: 0.14, peak: 0.07 });
  const lands = start + 0.2;
  const blow = thump(canvas, canvas.output, details.heavy ? 78 : 92, lands, 0.55 * force, 0.2);
  const ring = bellNote(canvas, canvas.output, varied(canvas, 392, 12), lands, 0.07 * force, 0.4);
  return lastOf(lift, blow, ring);
};
