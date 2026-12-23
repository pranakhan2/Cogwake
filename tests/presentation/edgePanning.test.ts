// Holding a dragged route near the edge of the screen moves the view on that
// way, quicker the nearer the edge and never in the middle.

import { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { edgePanStep } from '../../src/presentation/camera/edgePanning';

describe('edge panning', () => {
  it('leaves the view alone while the pointer is away from the edges', () => {
    expect(edgePanStep(new Vector2(0.5, -0.6), 40, 0.1).length()).toBeCloseTo(0);
  });

  it('moves towards the edge the pointer is at, and quicker the nearer', () => {
    const atTheEdge = edgePanStep(new Vector2(0, -1), 40, 0.1);
    const nearIt = edgePanStep(new Vector2(0, -0.85), 40, 0.1);
    expect(atTheEdge.x).toBeCloseTo(0);
    expect(atTheEdge.y).toBeLessThan(nearIt.y);
    expect(nearIt.y).toBeLessThan(0);
  });

  it('is no quicker for a pointer that has left the map altogether', () => {
    expect(edgePanStep(new Vector2(3, 0), 40, 0.1)).toEqual(edgePanStep(new Vector2(1, 0), 40, 0.1));
  });
});
