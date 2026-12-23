// The sounds of brass: metal poured hissing into its moulds and a cog tapped
// true at the brassworks, and the clock it all goes into, ticking and
// striking the quarter over the town.

import { bellNote, noisePuff, woodKnock } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

const tapsPerCog = 3;
const ticksPerPhrase = 4;
const secondsPerTick = 1;
/** Down and home again: the quarter, in the key of the building flourish. */
const chimeNotes = [659.3, 523.3, 587.3, 392] as const;
const secondsPerChimeNote = 0.62;

/** A long hiss as the metal runs, over a low bubbling. */
export const brassPour: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const run = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'bandpass',
    frequency: varied(canvas, 1500, 150),
    quality: 0.8,
    attackSeconds: 0.35,
    decaySeconds: 1.1,
    peak: 0.24,
  });
  const melt = noisePuff(canvas, canvas.output, start, {
    colour: 'pink',
    filterType: 'lowpass',
    frequency: varied(canvas, 260, 30),
    quality: 0.8,
    attackSeconds: 0.5,
    decaySeconds: 0.9,
    peak: 0.26,
  });
  return lastOf(run, melt);
};

/** A small hammer finding out whether a cog rings true. */
export const brassTap: SoundRecipe = (canvas) => {
  const pitch = varied(canvas, 1180, 60);
  const ends = Array.from({ length: tapsPerCog }, (_, tap) => bellNote(canvas, canvas.output, pitch, canvas.startTime + tap * varied(canvas, 0.27, 0.03), 0.12, 0.4));
  return lastOf(...ends);
};

/** Tick and tock by turns, evenly, for as long as a phrase of work: its rhythm has no give in it. */
export const clockTick: SoundRecipe = (canvas) => {
  const ends = Array.from({ length: ticksPerPhrase }, (_, tick) => woodKnock(canvas, canvas.output, tick % 2 === 0 ? 720 : 560, canvas.startTime + tick * secondsPerTick, 0.2));
  return lastOf(...ends);
};

/** Four notes on the bell. */
export const clockChime: SoundRecipe = (canvas) =>
  lastOf(...chimeNotes.map((note, index) => bellNote(canvas, canvas.output, note, canvas.startTime + index * secondsPerChimeNote, 0.16, 1.6)));
