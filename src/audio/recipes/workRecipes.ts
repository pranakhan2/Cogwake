// The sounds of people at work: sawing and chopping at the lumber camp,
// pick and chisel at the quarry and mine, a scythe in the fields, the
// smelter's pour, and hammering on building sites. Each is one stroke; the
// world's rhythms play them over and over with small variations.

import { noisePuff, thump, woodKnock } from '../synthesis/instrumentParts';
import { filterNode, gainNode, lastOf, noise, oscillator, shapedInto, strike, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** Saw teeth catch the wood this many times a second, which gives a saw its rasp. */
const sawTeethHertz = 38;

/** One stroke of a hand saw: band-limited noise rasped by the teeth, swelling and fading with the arm. */
export const sawStroke: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 0.42, 0.06);
  // Push and pull strokes differ: `heavy` is the push, a little lower and longer.
  const brightness = details.heavy ? 1700 : 2200;
  const wood = noise(canvas, 'pink', start, start + duration + 0.05);
  const teeth = gainNode(canvas, 0.6);
  const teethRate = oscillator(canvas, 'triangle', varied(canvas, sawTeethHertz, 4), start, start + duration + 0.05);
  const teethDepth = gainNode(canvas, 0.4);
  teethRate.connect(teethDepth);
  teethDepth.connect(teeth.gain);
  const envelope = shapedInto(canvas, wood, canvas.output, filterNode(canvas, 'bandpass', brightness, 1.3), teeth, filterNode(canvas, 'lowpass', 3200, 0.5));
  return swell(envelope.gain, start, 0.32, duration * 0.3, duration * 0.2, duration * 0.5);
};

/** An axe biting into a log: a woody "thock", a dull knock with a short splintering crack. */
export const axeChop: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const body = thump(canvas, canvas.output, varied(canvas, 150, 15), start, 0.5, 0.11);
  const knock = woodKnock(canvas, canvas.output, varied(canvas, 340, 30), start, 0.3);
  const splinter = noisePuff(canvas, canvas.output, start + 0.006, {
    colour: 'white',
    filterType: 'bandpass',
    frequency: 1800,
    quality: 1.2,
    attackSeconds: 0.002,
    decaySeconds: 0.05,
    peak: 0.12,
  });
  return lastOf(body, knock, splinter);
};

/** A pick on stone: a bright, short "tink" of iron with a gritty crack, softened so it never stings. */
export const pickStrike: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const ringHertz = varied(canvas, details.heavy ? 1250 : 1550, 80);
  const ringTone = oscillator(canvas, 'sine', ringHertz, start, start + 0.3);
  const ring = shapedInto(canvas, ringTone, canvas.output);
  const overtone = oscillator(canvas, 'sine', ringHertz * 2.7, start, start + 0.15);
  const overtoneEnvelope = shapedInto(canvas, overtone, canvas.output);
  const grit = noisePuff(canvas, canvas.output, start, {
    colour: 'white',
    filterType: 'bandpass',
    frequency: 2600,
    quality: 0.9,
    attackSeconds: 0.001,
    decaySeconds: 0.04,
    peak: 0.15,
  });
  const weight = thump(canvas, canvas.output, 120, start, 0.25, 0.07);
  return lastOf(strike(ring.gain, start, 0.12, 0.002, 0.2), strike(overtoneEnvelope.gain, start, 0.04, 0.001, 0.08), grit, weight);
};

/** A mallet on a chisel: a light, quick double tick, higher and gentler than the pick. */
export const chiselTap: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const ends = [0, 0.11].map((offset, index) => {
    const at = start + offset;
    const tone = oscillator(canvas, 'sine', varied(canvas, 2300, 120), at, at + 0.12);
    const envelope = shapedInto(canvas, tone, canvas.output);
    return lastOf(strike(envelope.gain, at, index === 0 ? 0.08 : 0.06, 0.001, 0.07), woodKnock(canvas, canvas.output, 600, at, 0.12));
  });
  return lastOf(...ends);
};

/** A small ore cart rolling out of the mine: a low rumble with the clack of rail joints passing under it. */
export const mineCartRoll: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 1.1, 0.2);
  const rumble = noise(canvas, 'brown', start, start + duration + 0.05);
  const rumbleEnvelope = shapedInto(canvas, rumble, canvas.output, filterNode(canvas, 'highpass', 60, 0.7), filterNode(canvas, 'lowpass', 300, 1.2));
  const rolled = swell(rumbleEnvelope.gain, start, 0.4, duration * 0.3, duration * 0.3, duration * 0.4);
  const clacks = [0.25, 0.55, 0.85].map((share) => woodKnock(canvas, canvas.output, varied(canvas, 480, 30), start + duration * share, 0.12));
  return lastOf(rolled, ...clacks);
};

/** Molten iron poured into a mould: a soft, rising sizzle that settles, over a low bubbling. */
export const smelterPour: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 1.7, 0.2);
  const sizzle = noise(canvas, 'white', start, start + duration + 0.05);
  const sizzleEnvelope = shapedInto(canvas, sizzle, canvas.output, filterNode(canvas, 'highpass', 2200, 0.5), filterNode(canvas, 'lowpass', 5500, 0.5));
  const hissed = swell(sizzleEnvelope.gain, start, 0.13, duration * 0.35, duration * 0.2, duration * 0.45);
  const bubbling = noise(canvas, 'brown', start, start + duration + 0.05);
  const bubbleRate = oscillator(canvas, 'sine', 7, start, start + duration + 0.05);
  const bubbleDepth = gainNode(canvas, 0.5);
  const bubbleLevel = gainNode(canvas, 0.5);
  bubbleRate.connect(bubbleDepth);
  bubbleDepth.connect(bubbleLevel.gain);
  const bubbleEnvelope = shapedInto(canvas, bubbling, canvas.output, filterNode(canvas, 'lowpass', 220, 1), bubbleLevel);
  return lastOf(hissed, swell(bubbleEnvelope.gain, start, 0.3, duration * 0.2, duration * 0.4, duration * 0.4));
};

/** A scythe through grain: an airy swish that sweeps upward as the blade travels. */
export const scytheSwish: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 0.5, 0.08);
  const air = noise(canvas, 'pink', start, start + duration + 0.05);
  const sweep = filterNode(canvas, 'bandpass', 900, 1.8);
  sweep.frequency.setValueAtTime(900, start);
  sweep.frequency.exponentialRampToValueAtTime(varied(canvas, 2600, 300), start + duration);
  const envelope = shapedInto(canvas, air, canvas.output, sweep);
  return swell(envelope.gain, start, 0.3, duration * 0.45, duration * 0.1, duration * 0.45);
};

/** A mallet driving a peg into a beam: a firm wooden knock with a short ring of the timber. */
export const hammerStrike: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const knock = woodKnock(canvas, canvas.output, varied(canvas, 420, 40), start, 0.4);
  const body = thump(canvas, canvas.output, 170, start, 0.3 * (0.6 + 0.4 * details.intensity), 0.08);
  return lastOf(knock, body);
};
