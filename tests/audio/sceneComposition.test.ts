// Ambience follows what the camera looks at.

import { describe, expect, it } from 'vitest';
import { composeScene, oceanNearLand, type TerrainSample } from '../../src/audio/ambience/sceneComposition';

describe('what the view takes in', () => {
  it('weights each tile by how central it is', () => {
    const samples: TerrainSample[] = [
      { terrain: 'forest', isNearLand: false, weight: 3 },
      { terrain: 'ocean', isNearLand: true, weight: 1 },
      { terrain: 'ocean', isNearLand: false, weight: 0 },
    ];
    expect(composeScene(samples)).toEqual({ shore: 0.25, openSea: 0, forest: 0.75, openLand: 0 });
  });

  it('shore tiles and ocean beside land both count as surf; far ocean as open sea', () => {
    const scene = composeScene([
      { terrain: 'shore', isNearLand: false, weight: 1 },
      { terrain: 'ocean', isNearLand: true, weight: 1 },
      { terrain: 'ocean', isNearLand: false, weight: 2 },
    ]);
    expect(scene.shore).toBeCloseTo(0.5);
    expect(scene.openSea).toBeCloseTo(0.5);
  });

  it('nothing in view is an empty scene', () => {
    expect(composeScene([])).toEqual({ shore: 0, openSea: 0, forest: 0, openLand: 0 });
  });

  it('finds ocean within reach of land', () => {
    // A 5 × 1 strip: land at the left end.
    const flags = oceanNearLand(['grass', 'ocean', 'ocean', 'ocean', 'ocean'], 5, 2);
    expect(flags).toEqual([false, true, true, false, false]);
  });
});
