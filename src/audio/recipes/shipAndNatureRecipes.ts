// Ships and the world around them: the steam horn on leaving harbour, the
// ship's bell on arriving, the creak of a wooden hull, and the songbirds
// that sing now and then over the land.

import { bellNote, brassNote } from '../synthesis/instrumentParts';
import { filterNode, gainNode, lastOf, oscillator, shapedInto, strike, swell } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** A deep steam horn on a fifth, the way a harbour tug sounds: low, round, never a blare. */
const hornRootHertz = 110;
const shipBellHertz = 620;

/** Leaving harbour: a long, low two-note horn through a dark filter. */
export const shipHorn: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const holdSeconds = varied(canvas, 1.1, 0.15);
  const dark = filterNode(canvas, 'lowpass', 700, 0.6);
  const level = gainNode(canvas, 1);
  dark.connect(level);
  level.connect(canvas.output);
  const root = brassNote(canvas, dark, hornRootHertz, { start, holdSeconds, peak: 0.45 });
  const fifth = brassNote(canvas, dark, hornRootHertz * 1.5, { start: start + 0.02, holdSeconds, peak: 0.28 });
  return lastOf(root, fifth);
};

/** Arriving: the ship's bell rung twice, a warm brass ring that dies away slowly. */
export const shipBell: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const strikes = [0, varied(canvas, 0.42, 0.04)];
  return lastOf(...strikes.map((offset, index) => bellNote(canvas, canvas.output, shipBellHertz, start + offset, index === 0 ? 0.3 : 0.24, 1.6)));
};

/** A wooden hull working in the swell: a slow, low groan that wavers in pitch. */
export const shipCreak: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const duration = varied(canvas, 0.8, 0.15);
  const baseHertz = varied(canvas, 95, 15);
  const timber = oscillator(canvas, 'sawtooth', baseHertz, start, start + duration + 0.05);
  timber.frequency.setValueAtTime(baseHertz, start);
  timber.frequency.linearRampToValueAtTime(baseHertz * 1.25, start + duration * 0.7);
  timber.frequency.linearRampToValueAtTime(baseHertz * 1.1, start + duration);
  const envelope = shapedInto(canvas, timber, canvas.output, filterNode(canvas, 'bandpass', baseHertz * 5, 4), filterNode(canvas, 'lowpass', 900, 0.5));
  return swell(envelope.gain, start, 0.2, duration * 0.4, duration * 0.2, duration * 0.4);
};

/** A small songbird: a few quick whistled syllables, each a sine sweeping through a little phrase. */
export const birdSong: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const syllables = 2 + Math.floor(canvas.random() * 4);
  const baseHertz = varied(canvas, 3400, 600);
  let at = start;
  const ends: number[] = [];
  for (let syllable = 0; syllable < syllables; syllable += 1) {
    const length = varied(canvas, 0.08, 0.03);
    const from = baseHertz * varied(canvas, 1, 0.15);
    const to = from * varied(canvas, 1.3, 0.25);
    const voice = oscillator(canvas, 'sine', from, at, at + length + 0.03);
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    voice.frequency.exponentialRampToValueAtTime(from * 0.9, at + length);
    const envelope = shapedInto(canvas, voice, canvas.output);
    ends.push(strike(envelope.gain, at, 0.12, length * 0.25, length * 0.75));
    at += length + varied(canvas, 0.06, 0.03);
  }
  return lastOf(...ends);
};
