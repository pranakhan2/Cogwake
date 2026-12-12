// The sounds of a steam train: the chuff of each piston stroke, the wheels
// over the rail joints, the whistle when it leaves a station, the hiss of
// steam as it stops, and the clunk of the couplings while it loads.

import { noisePuff, thump } from '../synthesis/instrumentParts';
import { filterNode, gainNode, lastOf, noise, oscillator, shapedInto, strike, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** A climbing engine labours: its chuffs are lower and longer. */
const climbingPitchShare = 0.75;
const chuffBrightnessHertz = 1100;
/** A warm three-pipe chime whistle, tuned to a soft G major chord rather than a shrill single pipe. */
const whistlePipeHertz = [392, 494, 587] as const;

/** One piston stroke: a soft, round puff of pink noise with a faint low push under it. */
export const trainChuff: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const pitch = details.heavy ? climbingPitchShare : 1;
  const strength = 0.45 + 0.55 * details.intensity;
  const puffEnd = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'bandpass',
    frequency: varied(canvas, chuffBrightnessHertz * pitch, 120),
    quality: 0.8,
    attackSeconds: 0.012,
    decaySeconds: details.heavy ? 0.26 : 0.17,
    peak: 0.55 * strength,
  });
  const pushEnd = thump(canvas, canvas.output, 70 * pitch, start, 0.18 * strength, 0.12);
  return lastOf(puffEnd, pushEnd);
};

/** Wheels over a rail joint: a muffled "ta-tum" of two quick low knocks. */
export const trainClatter: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const gap = 0.07 + 0.05 * (1 - details.intensity);
  const ends = [0, gap].map((offset, index) =>
    noisePuff(canvas, canvas.output, start + offset, {
      colour: 'brown',
      filterType: 'bandpass',
      frequency: varied(canvas, index === 0 ? 420 : 360, 30),
      quality: 1.6,
      attackSeconds: 0.003,
      decaySeconds: 0.06,
      peak: 0.5,
    }),
  );
  return lastOf(...ends);
};

/** The departure whistle: three soft pipes and their breath, rising a touch as the steam comes through. */
export const trainWhistle: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const holdSeconds = varied(canvas, 0.55, 0.1);
  const stop = start + holdSeconds + 0.8;
  const pipes = gainNode(canvas, 1);
  const mellow = filterNode(canvas, 'lowpass', 2200, 0.5);
  pipes.connect(mellow);
  const envelope = shapedInto(canvas, mellow, canvas.output);
  for (const [index, pipeHertz] of whistlePipeHertz.entries()) {
    const pipe = oscillator(canvas, 'triangle', pipeHertz * 0.97, start, stop);
    pipe.frequency.linearRampToValueAtTime(pipeHertz, start + 0.12);
    const level = gainNode(canvas, 0.22 / (index + 1) + 0.08);
    pipe.connect(level);
    level.connect(pipes);
  }
  const breath = noise(canvas, 'pink', start, stop);
  const breathTone = filterNode(canvas, 'bandpass', 900, 1.2);
  const breathLevel = gainNode(canvas, 0.25);
  breath.connect(breathTone);
  breathTone.connect(breathLevel);
  breathLevel.connect(pipes);
  return swell(envelope.gain, start, 0.5, 0.09, holdSeconds, 0.45);
};

/** Arriving: brakes on and steam let off, a long soft hiss that sighs away. */
export const trainBrakeHiss: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 1.4, 0.2);
  const steam = noise(canvas, 'white', start, start + duration + 0.1);
  const soften = filterNode(canvas, 'lowpass', 4200, 0.4);
  soften.frequency.setValueAtTime(4200, start);
  soften.frequency.exponentialRampToValueAtTime(1600, start + duration);
  const envelope = shapedInto(canvas, steam, canvas.output, filterNode(canvas, 'highpass', 900, 0.5), soften);
  const sigh = swell(envelope.gain, start, 0.22, 0.05, duration * 0.25, duration * 0.7);
  const settle = thump(canvas, canvas.output, 60, start, 0.12, 0.2);
  return lastOf(sigh, settle);
};

/** Wagons taking up the slack: two dull metal clunks, the second softer, with a short low ring. */
export const couplingClunk: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const ends = [0, varied(canvas, 0.16, 0.03)].map((offset, index) => {
    const at = start + offset;
    const level = index === 0 ? 1 : 0.6;
    const knock = thump(canvas, canvas.output, 95, at, 0.45 * level, 0.1);
    const metal = noisePuff(canvas, canvas.output, at, {
      colour: 'white',
      filterType: 'bandpass',
      frequency: 650,
      quality: 3,
      attackSeconds: 0.002,
      decaySeconds: 0.05,
      peak: 0.18 * level,
    });
    const ringTone = oscillator(canvas, 'sine', varied(canvas, 310, 15), at, at + 0.3);
    const ring = shapedInto(canvas, ringTone, canvas.output);
    return lastOf(knock, metal, strike(ring.gain, at, 0.06 * level, 0.003, 0.22));
  });
  return lastOf(...ends);
};
