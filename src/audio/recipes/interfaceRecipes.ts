// The interface's sounds: small, quiet and quick, like the clicks and ticks
// of a well-made brass instrument. None is a buzzer; even a refusal is a soft
// falling pair of notes.

import { bellNote, noisePuff, thump, woodKnock } from '../synthesis/instrumentParts';
import { filterNode, lastOf, noise, oscillator, shapedInto, strike, swell } from '../synthesis/soundParts';
import type { SoundCanvas, SoundRecipe } from '../synthesis/soundRecipe';

/** A soft rounded tone that glides between two pitches: the body of the panel and pause sounds. */
function glide(canvas: SoundCanvas, fromHertz: number, toHertz: number, start: number, seconds: number, peak: number): number {
  const tone = oscillator(canvas, 'sine', fromHertz, start, start + seconds + 0.05);
  tone.frequency.setValueAtTime(fromHertz, start);
  tone.frequency.exponentialRampToValueAtTime(toHertz, start + seconds);
  const envelope = shapedInto(canvas, tone, canvas.output);
  return strike(envelope.gain, start, peak, 0.01, seconds);
}

/** A breath of air sweeping between two brightnesses, like a panel sliding past. */
function airSweep(canvas: SoundCanvas, fromHertz: number, toHertz: number, start: number, seconds: number): number {
  const air = noise(canvas, 'pink', start, start + seconds + 0.05);
  const sweep = filterNode(canvas, 'bandpass', fromHertz, 1.5);
  sweep.frequency.setValueAtTime(fromHertz, start);
  sweep.frequency.exponentialRampToValueAtTime(toHertz, start + seconds);
  const envelope = shapedInto(canvas, air, canvas.output, sweep);
  return swell(envelope.gain, start, 0.12, seconds * 0.4, 0, seconds * 0.6);
}

/** A soft wooden tick under the finger. */
export const tap: SoundRecipe = (canvas) => woodKnock(canvas, canvas.output, 900, canvas.startTime, 0.12);

/** A panel opens: air sweeping up and a small rising note. */
export const panelOpen: SoundRecipe = (canvas) =>
  lastOf(airSweep(canvas, 500, 1500, canvas.startTime, 0.16), glide(canvas, 520, 780, canvas.startTime + 0.02, 0.12, 0.08));

/** A panel closes: the same, falling. */
export const panelClose: SoundRecipe = (canvas) =>
  lastOf(airSweep(canvas, 1400, 450, canvas.startTime, 0.15), glide(canvas, 700, 470, canvas.startTime + 0.01, 0.11, 0.07));

/** A tool taken up: a brass latch clicking into place with a tiny ring. */
export const toolSelected: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(woodKnock(canvas, canvas.output, 1100, start, 0.1), bellNote(canvas, canvas.output, 1320, start + 0.015, 0.05, 0.25));
};

/** Something placed: a firm, satisfying set-down with a little bell on top. */
export const buildPlaced: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(thump(canvas, canvas.output, 120, start, 0.45, 0.14), woodKnock(canvas, canvas.output, 380, start, 0.2), bellNote(canvas, canvas.output, 1046.5, start + 0.05, 0.07, 0.5));
};

/** Taken back: a reverse whoosh falling to a soft low tick. */
export const undo: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(airSweep(canvas, 1800, 400, start, 0.2), woodKnock(canvas, canvas.output, 300, start + 0.19, 0.12));
};

/** "Not like that": two soft notes falling a third, rounded and kind. */
export const refusal: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(glide(canvas, 392, 390, start, 0.16, 0.12), glide(canvas, 311, 308, start + 0.13, 0.22, 0.11));
};

/** The drawn route stops short: a single muted wooden knock, low and quiet. */
export const stopShort: SoundRecipe = (canvas) => woodKnock(canvas, canvas.output, 260, canvas.startTime, 0.12);

/** Not enough in store: a hollow double knock, like tapping an empty crate. */
export const notEnough: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(woodKnock(canvas, canvas.output, 240, start, 0.16), woodKnock(canvas, canvas.output, 200, start + 0.12, 0.13), thump(canvas, canvas.output, 90, start, 0.15, 0.2));
};

/** New advice from the guide: a pocket watch ticking twice, then a tiny chime. */
export const adviceChime: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const tick = (at: number) =>
    noisePuff(canvas, canvas.output, at, { colour: 'white', filterType: 'bandpass', frequency: 3800, quality: 4, attackSeconds: 0.001, decaySeconds: 0.018, peak: 0.12 });
  return lastOf(tick(start), tick(start + 0.12), bellNote(canvas, canvas.output, 1568, start + 0.26, 0.07, 0.7));
};

/** A settler arrives: a friendly rising pair of soft marimba-like notes. */
export const settlerArrives: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  const note = (hertz: number, at: number) => {
    const tone = oscillator(canvas, 'sine', hertz, at, at + 0.5);
    const envelope = shapedInto(canvas, tone, canvas.output);
    const overtone = oscillator(canvas, 'sine', hertz * 4, at, at + 0.15);
    const overtoneEnvelope = shapedInto(canvas, overtone, canvas.output);
    return lastOf(strike(envelope.gain, at, 0.12, 0.004, 0.4), strike(overtoneEnvelope.gain, at, 0.025, 0.002, 0.06));
  };
  return lastOf(note(659.3, start), note(880, start + 0.13));
};

/** The game speed changed: one ratchet click per step of the speed chosen. */
export const speedChange: SoundRecipe = (canvas, details) => {
  const start = canvas.startTime;
  const clicks = Math.max(1, Math.min(3, Math.round(details.count)));
  const ends: number[] = [];
  for (let click = 0; click < clicks; click += 1) {
    ends.push(woodKnock(canvas, canvas.output, 1000 + click * 160, start + click * 0.07, 0.1));
  }
  return lastOf(...ends);
};

/** Paused: a tick and a low note winding down, like a clock stopping. */
export const pause: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(woodKnock(canvas, canvas.output, 800, start, 0.1), glide(canvas, 440, 294, start + 0.04, 0.25, 0.09));
};

/** Running again: the same, winding up. */
export const resume: SoundRecipe = (canvas) => {
  const start = canvas.startTime;
  return lastOf(woodKnock(canvas, canvas.output, 800, start, 0.1), glide(canvas, 294, 440, start + 0.04, 0.22, 0.09));
};
