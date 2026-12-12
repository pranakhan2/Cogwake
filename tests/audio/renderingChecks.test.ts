// The checks every rendered sound must pass catch silence, clipping, offset and clicks.

import { describe, expect, it } from 'vitest';
import { measureRendering, problemsWithRendering } from '../../src/audio/preview/renderingChecks';
import { encodeMonoWav, mixDownAtHalfRate } from '../../src/audio/preview/wavEncoding';

const sampleRate = 8000;
const anyLength = { shortestSeconds: 0, longestSeconds: 10 };

/** Half a second of a 200 Hz tone under a smooth bell-shaped envelope: a well-made sound. */
function wellMadeTone(peak = 0.5): Float32Array {
  const samples = new Float32Array(sampleRate / 2);
  return samples.map((_, index) => peak * Math.sin((Math.PI * index) / samples.length) ** 2 * Math.sin((2 * Math.PI * 200 * index) / sampleRate));
}

describe('rendering checks', () => {
  it('a smooth tone passes', () => {
    expect(problemsWithRendering(measureRendering([wellMadeTone()], sampleRate), anyLength)).toEqual([]);
  });

  it('silence, clipping and an offset are each named', () => {
    expect(problemsWithRendering(measureRendering([new Float32Array(100)], sampleRate), anyLength).join()).toMatch(/silent/);
    expect(problemsWithRendering(measureRendering([wellMadeTone(1.2)], sampleRate), anyLength).join()).toMatch(/clips/);
    const offset = wellMadeTone().map((sample) => sample + 0.05);
    expect(problemsWithRendering(measureRendering([offset], sampleRate), anyLength).join()).toMatch(/off-centre/);
  });

  it('a sound cut off abruptly ends with a click', () => {
    const cut = wellMadeTone().slice(0, sampleRate / 8);
    expect(problemsWithRendering(measureRendering([cut], sampleRate), anyLength).join()).toMatch(/ends with a click/);
  });

  it('measures how long a sound is audible and flags an unexpected length', () => {
    const measured = measureRendering([wellMadeTone()], sampleRate);
    expect(measured.audibleSeconds).toBeGreaterThan(0.45);
    expect(problemsWithRendering(measured, { shortestSeconds: 1, longestSeconds: 2 }).join()).toMatch(/lasts/);
  });
});

describe('WAV preview files', () => {
  it('mixes down to mono at half the rate', () => {
    const mixed = mixDownAtHalfRate([Float32Array.from([1, 1, 0, 0]), Float32Array.from([0, 0, 1, 1])]);
    expect(Array.from(mixed)).toEqual([0.5, 0.5]);
  });

  it('writes a valid 16-bit mono header and data', () => {
    const bytes = encodeMonoWav(Float32Array.from([0, 1, -1]), 24000);
    const view = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getInt16(46, true)).toBe(0x7fff);
    expect(bytes.length).toBe(44 + 6);
  });
});
