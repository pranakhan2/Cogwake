// What a rendered sound must be like to be fit to play: audible, never
// clipping, centred on zero, starting and ending in silence (so it cannot
// click), and of a sensible length. Pure functions on sample arrays, used by
// the browser check that renders every sound offline.

/** Comfortably below full scale: the master and limiter still sit after this in the live game. */
export const clippingPeak = 1;
const quietestAudiblePeak = 0.005;
/** A sound's mean must be this close to zero, or it would thump and waste headroom. */
const largestDirectCurrentOffset = 0.002;
/**
 * A sound must begin at silence (its very first samples) and end at silence
 * (its last few milliseconds), and never jump by more than `largestStep`
 * between two samples: any of those would be heard as a click. A struck
 * sound may still rise within a couple of milliseconds; that is an attack,
 * not a click.
 */
const edgeSilenceLevel = 0.01;
const startWindowSeconds = 0.0001;
const endWindowSeconds = 0.005;
const largestStep = 0.25;
/** A sound has ended once it stays below this share of its peak (60 dB down). */
const endThresholdShareOfPeak = 0.001;

export interface RenderingMeasurements {
  readonly peak: number;
  readonly directCurrentOffset: number;
  readonly startLevel: number;
  readonly endLevel: number;
  /** The largest change between two neighbouring samples. */
  readonly largestStep: number;
  /** Seconds from the start until the sound stays 60 dB below its peak. */
  readonly audibleSeconds: number;
}

export interface DurationRange {
  readonly shortestSeconds: number;
  readonly longestSeconds: number;
}

export function measureRendering(channels: readonly Float32Array[], sampleRate: number): RenderingMeasurements {
  const length = channels[0]?.length ?? 0;
  const startSamples = Math.max(1, Math.round(startWindowSeconds * sampleRate));
  const endSamples = Math.max(1, Math.round(endWindowSeconds * sampleRate));
  let peak = 0;
  let step = 0;
  let total = 0;
  let startLevel = 0;
  let endLevel = 0;
  for (const samples of channels) {
    for (let index = 0; index < length; index += 1) {
      const sample = samples[index] ?? 0;
      const level = Math.abs(sample);
      peak = Math.max(peak, level);
      total += sample;
      step = Math.max(step, Math.abs(sample - (samples[index - 1] ?? 0)));
      if (index < startSamples) {
        startLevel = Math.max(startLevel, level);
      }
      if (index >= length - endSamples) {
        endLevel = Math.max(endLevel, level);
      }
    }
  }
  return {
    peak,
    directCurrentOffset: length === 0 ? 0 : total / (length * channels.length),
    startLevel,
    endLevel,
    largestStep: step,
    audibleSeconds: lastAudibleSample(channels, peak * endThresholdShareOfPeak) / sampleRate,
  };
}

/** Every way the rendering falls short; an empty list means it is fit to play. */
export function problemsWithRendering(measured: RenderingMeasurements, expected: DurationRange): string[] {
  const problems: string[] = [];
  if (measured.peak < quietestAudiblePeak) {
    problems.push(`silent (peak ${measured.peak.toFixed(4)})`);
  }
  if (measured.peak >= clippingPeak) {
    problems.push(`clips (peak ${measured.peak.toFixed(3)})`);
  }
  if (Math.abs(measured.directCurrentOffset) > largestDirectCurrentOffset) {
    problems.push(`off-centre (mean ${measured.directCurrentOffset.toFixed(4)})`);
  }
  if (measured.startLevel > edgeSilenceLevel) {
    problems.push(`starts with a click (${measured.startLevel.toFixed(3)})`);
  }
  if (measured.endLevel > edgeSilenceLevel) {
    problems.push(`ends with a click (${measured.endLevel.toFixed(3)})`);
  }
  if (measured.largestStep > largestStep) {
    problems.push(`jumps by ${measured.largestStep.toFixed(3)} between samples`);
  }
  if (measured.audibleSeconds < expected.shortestSeconds || measured.audibleSeconds > expected.longestSeconds) {
    problems.push(`lasts ${measured.audibleSeconds.toFixed(2)} s, expected ${expected.shortestSeconds}–${expected.longestSeconds} s`);
  }
  return problems;
}

function lastAudibleSample(channels: readonly Float32Array[], threshold: number): number {
  let last = 0;
  for (const samples of channels) {
    for (let index = samples.length - 1; index > last; index -= 1) {
      if (Math.abs(samples[index] ?? 0) > threshold) {
        last = index;
        break;
      }
    }
  }
  return last;
}
