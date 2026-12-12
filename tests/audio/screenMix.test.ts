// A sound is as loud, and as far left or right, as it appears on screen.

import { describe, expect, it } from 'vitest';
import { mixForPlacement, zoomDetail, type ScreenPlacement } from '../../src/audio/positioning/screenMix';

const view = { viewWidth: 1000, viewHeight: 600 };
const zoomedIn = 6;
const zoomedOut = 60;

function placed(left: number, top: number, tilesAcrossShortSide = zoomedIn): ScreenPlacement {
  return { left, top, tilesAcrossShortSide, ...view };
}

describe('screen position to loudness and pan', () => {
  it('the middle of the view, zoomed in, is full loudness and centred', () => {
    expect(mixForPlacement(placed(500, 300))).toEqual({ gain: 1, pan: 0 });
  });

  it('things fade towards the edges and fall silent well beyond them', () => {
    const middle = mixForPlacement(placed(500, 300)).gain;
    const edge = mixForPlacement(placed(1000, 300)).gain;
    const beyond = mixForPlacement(placed(1800, 300)).gain;
    expect(edge).toBeLessThan(middle);
    expect(edge).toBeGreaterThan(0.2);
    expect(beyond).toBe(0);
  });

  it('things on the right are panned right, on the left left, never hard over', () => {
    const right = mixForPlacement(placed(950, 300)).pan;
    const left = mixForPlacement(placed(50, 300)).pan;
    expect(right).toBeGreaterThan(0.5);
    expect(left).toBeLessThan(-0.5);
    expect(Math.abs(mixForPlacement(placed(3000, 300)).pan)).toBeLessThanOrEqual(0.75);
  });

  it('zoomed out, the world is quieter and narrower but not silent', () => {
    const near = mixForPlacement(placed(900, 300, zoomedIn));
    const far = mixForPlacement(placed(900, 300, zoomedOut));
    expect(far.gain).toBeLessThan(near.gain / 3);
    expect(far.gain).toBeGreaterThan(0);
    expect(Math.abs(far.pan)).toBeLessThan(Math.abs(near.pan));
  });

  it('zoom detail runs from 1 close up to 0 far out, evenly on a log scale', () => {
    expect(zoomDetail(4)).toBe(1);
    expect(zoomDetail(80)).toBe(0);
    expect(zoomDetail(Math.sqrt(8 * 40))).toBeCloseTo(0.5);
  });

  it('an empty view hears nothing', () => {
    expect(mixForPlacement({ left: 0, top: 0, viewWidth: 0, viewHeight: 0, tilesAcrossShortSide: 5 }).gain).toBe(0);
  });
});
