// The small building blocks every recipe is made of: gains, filters,
// oscillators, noise and the two envelope shapes. Envelopes always begin and
// end at exactly zero, which is what keeps every sound free of clicks.

import type { NoiseColour } from './noiseBank';
import type { SoundCanvas } from './soundRecipe';

/** Below this an exponential fade is inaudible; the last step to zero is linear and short. */
const silentFraction = 0.001;
const finalFadeSeconds = 0.012;

export function gainNode(canvas: SoundCanvas, value = 0): GainNode {
  const node = canvas.context.createGain();
  node.gain.value = value;
  return node;
}

export function filterNode(canvas: SoundCanvas, type: BiquadFilterType, frequency: number, quality = 0.7): BiquadFilterNode {
  const node = canvas.context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = quality;
  return node;
}

/** Connects the nodes one after another and returns the first, to connect sources to. */
export function chain(first: AudioNode, ...rest: AudioNode[]): AudioNode {
  let previous = first;
  for (const node of rest) {
    previous.connect(node);
    previous = node;
  }
  return first;
}

/** An oscillator playing from `start` to `stop`. */
export function oscillator(canvas: SoundCanvas, type: OscillatorType, frequency: number, start: number, stop: number): OscillatorNode {
  const node = canvas.context.createOscillator();
  node.type = type;
  node.frequency.value = frequency;
  node.start(start);
  node.stop(stop);
  return node;
}

/** Noise of a colour playing from `start` to `stop`. */
export function noise(canvas: SoundCanvas, colour: NoiseColour, start: number, stop: number): AudioBufferSourceNode {
  return canvas.noise.source(colour, start, stop, canvas.random);
}

/**
 * A struck shape: silence, a quick rise to `peak`, then an exponential
 * decay (the way a knock, a chuff or a bell dies away). Returns its end.
 */
export function strike(parameter: AudioParam, start: number, peak: number, attackSeconds: number, decaySeconds: number): number {
  const peakTime = start + attackSeconds;
  const quietTime = peakTime + decaySeconds;
  parameter.setValueAtTime(0, start);
  parameter.linearRampToValueAtTime(peak, peakTime);
  parameter.exponentialRampToValueAtTime(Math.max(peak * silentFraction, 1e-6), quietTime);
  parameter.linearRampToValueAtTime(0, quietTime + finalFadeSeconds);
  return quietTime + finalFadeSeconds;
}

/**
 * A breathed shape: silence, a rise to `peak`, a hold, then a fall to
 * silence (a whistle, a hiss, a gust). Returns its end.
 */
export function swell(parameter: AudioParam, start: number, peak: number, riseSeconds: number, holdSeconds: number, fallSeconds: number): number {
  const heldUntil = start + riseSeconds + holdSeconds;
  const end = heldUntil + fallSeconds;
  parameter.setValueAtTime(0, start);
  parameter.linearRampToValueAtTime(peak, start + riseSeconds);
  parameter.setValueAtTime(peak, heldUntil);
  // Falls on a curve that sounds even to the ear, finishing at true zero.
  parameter.exponentialRampToValueAtTime(Math.max(peak * 0.05, 1e-6), end - finalFadeSeconds);
  parameter.linearRampToValueAtTime(0, end);
  return end;
}

/** A source through an envelope gain into a destination; returns the gain so the caller can shape it. */
export function shapedInto(canvas: SoundCanvas, source: AudioNode, destination: AudioNode, ...filters: AudioNode[]): GainNode {
  const envelope = gainNode(canvas);
  chain(source, ...filters, envelope, destination);
  return envelope;
}

/** The later of several end times: when a sound made of several parts has finished. */
export function lastOf(...endTimes: number[]): number {
  return Math.max(...endTimes);
}
