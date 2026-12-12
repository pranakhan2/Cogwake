// Reusable instruments built from the sound parts: a soft brass note, a
// small bell, a padded thump, a wooden knock and a filtered noise puff. Each
// plays one note into a destination and returns when it has died away.

import type { NoiseColour } from './noiseBank';
import { filterNode, gainNode, lastOf, noise, oscillator, shapedInto, strike, swell } from './soundParts';
import type { SoundCanvas } from './soundRecipe';

/** Brass warms up as it is blown: the filter opens from this many times the pitch to `brassOpenHarmonics`. */
const brassClosedHarmonics = 1.5;
const brassOpenHarmonics = 5;
/** Two reeds a few cents apart give the chorus of a real horn rather than a buzzer. */
const brassDetuneCents = 7;
const brassVibratoHertz = 5.2;
const brassVibratoDepthCents = 9;

export interface NoteTiming {
  readonly start: number;
  readonly holdSeconds: number;
  readonly peak: number;
}

/** A rounded brass note: two detuned saws through a lowpass that opens as the note speaks, with light vibrato. */
export function brassNote(canvas: SoundCanvas, destination: AudioNode, frequency: number, timing: NoteTiming): number {
  const { start, holdSeconds, peak } = timing;
  const riseSeconds = 0.05;
  const fallSeconds = 0.22;
  const stop = start + riseSeconds + holdSeconds + fallSeconds + 0.05;
  const tone = filterNode(canvas, 'lowpass', frequency * brassClosedHarmonics, 0.9);
  tone.frequency.setValueAtTime(frequency * brassClosedHarmonics, start);
  tone.frequency.linearRampToValueAtTime(frequency * brassOpenHarmonics, start + riseSeconds * 2);
  tone.frequency.setTargetAtTime(frequency * (brassOpenHarmonics * 0.6), start + riseSeconds * 2, holdSeconds + 0.1);
  const envelope = gainNode(canvas);
  tone.connect(envelope);
  envelope.connect(destination);
  const vibrato = oscillator(canvas, 'sine', brassVibratoHertz, start, stop);
  const vibratoDepth = gainNode(canvas, brassVibratoDepthCents);
  vibrato.connect(vibratoDepth);
  // Each reed at half level, so the pair together peaks where one would.
  const reeds = gainNode(canvas, 0.5);
  reeds.connect(tone);
  for (const detune of [-brassDetuneCents, brassDetuneCents]) {
    const reed = oscillator(canvas, 'sawtooth', frequency, start, stop);
    reed.detune.value = detune;
    vibratoDepth.connect(reed.detune);
    reed.connect(reeds);
  }
  return swell(envelope.gain, start, peak, riseSeconds, holdSeconds, fallSeconds);
}

/** Bell partials: a struck bell's overtones are not whole multiples, which is what makes it a bell. */
const bellPartials: readonly { readonly ratio: number; readonly level: number; readonly decayShare: number }[] = [
  { ratio: 1, level: 1, decayShare: 1 },
  { ratio: 2.0, level: 0.45, decayShare: 0.7 },
  { ratio: 2.76, level: 0.3, decayShare: 0.45 },
  { ratio: 5.4, level: 0.12, decayShare: 0.25 },
];

/** A small brass bell: sine partials at bell ratios, each dying away faster the higher it is. */
export function bellNote(canvas: SoundCanvas, destination: AudioNode, frequency: number, start: number, peak: number, decaySeconds: number): number {
  const endTimes = bellPartials.map((partial) => {
    const partialDecay = decaySeconds * partial.decayShare;
    const tone = oscillator(canvas, 'sine', frequency * partial.ratio, start, start + partialDecay + 0.1);
    const envelope = shapedInto(canvas, tone, destination);
    return strike(envelope.gain, start, peak * partial.level, 0.004, partialDecay);
  });
  return lastOf(...endTimes);
}

/** A padded thump: a low sine whose pitch drops as it dies, like a sack set down or a buffer meeting a buffer. */
export function thump(canvas: SoundCanvas, destination: AudioNode, frequency: number, start: number, peak: number, decaySeconds: number): number {
  const tone = oscillator(canvas, 'sine', frequency * 1.6, start, start + decaySeconds + 0.05);
  tone.frequency.setValueAtTime(frequency * 1.6, start);
  tone.frequency.exponentialRampToValueAtTime(frequency, start + Math.min(0.05, decaySeconds / 2));
  const envelope = shapedInto(canvas, tone, destination);
  return strike(envelope.gain, start, peak, 0.004, decaySeconds);
}

/** A wooden knock: a short resonant ping of filtered noise and a hollow sine, like a mallet on a block. */
export function woodKnock(canvas: SoundCanvas, destination: AudioNode, frequency: number, start: number, peak: number): number {
  const decaySeconds = 0.09;
  const body = oscillator(canvas, 'triangle', frequency, start, start + decaySeconds + 0.05);
  const bodyEnvelope = shapedInto(canvas, body, destination);
  const crack = noise(canvas, 'white', start, start + 0.05);
  const crackEnvelope = shapedInto(canvas, crack, destination, filterNode(canvas, 'bandpass', frequency * 3, 2.5));
  return lastOf(strike(bodyEnvelope.gain, start, peak, 0.002, decaySeconds), strike(crackEnvelope.gain, start, peak * 0.5, 0.001, 0.025));
}

export interface PuffShape {
  readonly colour: NoiseColour;
  readonly filterType: BiquadFilterType;
  readonly frequency: number;
  readonly quality: number;
  readonly attackSeconds: number;
  readonly decaySeconds: number;
  readonly peak: number;
}

/** A puff of filtered noise: steam from a cylinder, a breath of wind, a hiss. */
export function noisePuff(canvas: SoundCanvas, destination: AudioNode, start: number, shape: PuffShape): number {
  const stop = start + shape.attackSeconds + shape.decaySeconds + 0.05;
  const source = noise(canvas, shape.colour, start, stop);
  const filter = filterNode(canvas, shape.filterType, shape.frequency, shape.quality);
  const envelope = shapedInto(canvas, source, destination, filter);
  return strike(envelope.gain, start, shape.peak, shape.attackSeconds, shape.decaySeconds);
}
