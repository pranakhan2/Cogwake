// Sounds that reward the player: the flourish when a building or a stretch
// of track is finished, the rising peal when a line of track wakes, the brass fanfare for a completed goal, and the run
// of sleeper thunks as freshly drawn track (or road) is staked out.

import { bellNote, brassNote, noisePuff, thump } from '../synthesis/instrumentParts';
import { lastOf } from '../synthesis/soundParts';
import { varied, type SoundRecipe } from '../synthesis/soundRecipe';

/** Note frequencies of a warm C major, the key of every reward so they sit well together. */
const noteHertz = { g3: 196, c4: 261.6, e4: 329.6, g4: 392, c5: 523.3, e5: 659.3, g5: 784, c6: 1046.5 } as const;

/** Most thunks a run plays, however long the track: enough to feel the length, never a drum roll. */
const longestThunkRun = 12;
const thunkSpacingSeconds = 0.065;

/** A building finished: a rising brass arpeggio crowned with a small bell. */
export const buildingDone: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const notes = [noteHertz.c4, noteHertz.e4, noteHertz.g4];
  const ends = notes.map((hertz, index) => brassNote(canvas, canvas.output, hertz, { start: start + index * 0.11, holdSeconds: 0.08 + index * 0.1, peak: 0.34 }));
  ends.push(bellNote(canvas, canvas.output, noteHertz.c6, start + 0.33, 0.12, 0.9));
  return lastOf(...ends);
};

/** A stretch of track or road finished: two bright bell notes over a firm thunk. */
export const worksDone: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(
    thump(canvas, canvas.output, 110, start, 0.35, 0.14),
    bellNote(canvas, canvas.output, noteHertz.g5, start + 0.04, 0.12, 0.6),
    bellNote(canvas, canvas.output, noteHertz.c6, start + 0.16, 0.12, 0.8),
  );
};

/** A line of track wakes into a loop: a quick rising peal of bells over a soft chuff of steam. */
export const trackWakes: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const peal = [noteHertz.c5, noteHertz.e5, noteHertz.g5, noteHertz.c6];
  return lastOf(
    noisePuff(canvas, canvas.output, start, { colour: 'pink', filterType: 'bandpass', frequency: 1800, quality: 0.8, attackSeconds: 0.03, decaySeconds: 0.35, peak: 0.12 }),
    ...peal.map((hertz, index) => bellNote(canvas, canvas.output, hertz, start + index * 0.09, 0.12, 0.6 + index * 0.12)),
  );
};

/** A goal completed: a short brass fanfare, G–C–E then a held C major chord. */
export const goalFanfare: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const leadIns: readonly (readonly [number, number])[] = [
    [noteHertz.g4, 0],
    [noteHertz.c5, 0.16],
    [noteHertz.e5, 0.32],
  ];
  const ends = leadIns.map(([hertz, offset]) => brassNote(canvas, canvas.output, hertz, { start: start + offset, holdSeconds: 0.09, peak: 0.32 }));
  const chordStart = start + 0.5;
  for (const hertz of [noteHertz.c4, noteHertz.g4, noteHertz.c5, noteHertz.e5]) {
    ends.push(brassNote(canvas, canvas.output, hertz, { start: chordStart, holdSeconds: 0.75, peak: 0.2 }));
  }
  ends.push(thump(canvas, canvas.output, noteHertz.g3 / 2, chordStart, 0.25, 0.4));
  return lastOf(...ends);
};

/** Track staked out: one sleeper thunk per tile (up to a dozen), rising a little in pitch as the run goes on. */
export const trackLaid: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const thunks = Math.max(2, Math.min(longestThunkRun, Math.round(details.count)));
  const ends: number[] = [];
  for (let thunk = 0; thunk < thunks; thunk += 1) {
    const at = start + thunk * thunkSpacingSeconds;
    const rise = 1 + (thunk / thunks) * 0.18;
    ends.push(thump(canvas, canvas.output, varied(canvas, 140, 6) * rise, at, 0.38, 0.09));
    ends.push(
      noisePuff(canvas, canvas.output, at, {
        colour: 'pink',
        filterType: 'bandpass',
        frequency: 700 * rise,
        quality: 1.5,
        attackSeconds: 0.002,
        decaySeconds: 0.05,
        peak: 0.16,
      }),
    );
  }
  return lastOf(...ends);
};

/** A road staked out: a run of soft gravel crunches, one per tile up to a dozen. */
export const roadLaid: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const crunches = Math.max(2, Math.min(longestThunkRun, Math.round(details.count)));
  const ends: number[] = [];
  for (let crunch = 0; crunch < crunches; crunch += 1) {
    ends.push(
      noisePuff(canvas, canvas.output, start + crunch * thunkSpacingSeconds * 1.1, {
        colour: 'pink',
        filterType: 'bandpass',
        frequency: varied(canvas, 1300, 200),
        quality: 0.9,
        attackSeconds: 0.008,
        decaySeconds: 0.07,
        peak: 0.28,
      }),
    );
  }
  return lastOf(...ends);
};
