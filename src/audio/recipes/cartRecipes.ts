// The sounds of hand carts: the creak of a wooden wheel turning, and the soft
// thud of goods lifted on or set down. (Their rumble is a bed: see bedRecipes.)

import { noisePuff, thump } from '../synthesis/instrumentParts';
import { filterNode, lastOf, oscillator, shapedInto, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** A wooden wheel turning on its axle: a low, wavering squeak, softened until it is more groan than squeal. */
export const cartCreak: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 0.28, 0.06);
  const baseHertz = varied(canvas, details.heavy ? 150 : 185, 20);
  const wood = oscillator(canvas, 'sawtooth', baseHertz, start, start + duration + 0.05);
  wood.frequency.setValueAtTime(baseHertz, start);
  wood.frequency.linearRampToValueAtTime(baseHertz * varied(canvas, 1.12, 0.05), start + duration * 0.6);
  wood.frequency.linearRampToValueAtTime(baseHertz * 0.95, start + duration);
  const envelope = shapedInto(canvas, wood, canvas.output, filterNode(canvas, 'bandpass', baseHertz * 4, 3), filterNode(canvas, 'lowpass', 1400, 0.5));
  return swell(envelope.gain, start, 0.18 * (0.5 + 0.5 * details.intensity), 0.06, duration * 0.3, duration * 0.5);
};

/** A sack or crate set down on a wooden cart bed: a padded thud with a little knock of timber. */
export const cartThud: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const body = thump(canvas, canvas.output, details.heavy ? 85 : 110, start, 0.5, 0.16);
  const timber = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'bandpass',
    frequency: varied(canvas, 520, 60),
    quality: 1.4,
    attackSeconds: 0.003,
    decaySeconds: 0.07,
    peak: 0.22,
  });
  return lastOf(body, timber);
};
