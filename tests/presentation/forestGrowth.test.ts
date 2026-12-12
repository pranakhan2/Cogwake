// How the trees on a forest tile follow its stock: felled whole, grown back
// as saplings side by side, and never popping in a step change of size.

import { describe, expect, it } from 'vitest';
import { initialTreeHeights, treeHeightsAfter } from '../../src/presentation/world/scenery/forestGrowth';

const total = (heights: readonly number[]) => heights.reduce((sum, height) => sum + height, 0);

describe('trees following the forest stock', () => {
  it('fells whole trees, tallest first, leaving the rest standing full grown', () => {
    const thinned = treeHeightsAfter(initialTreeHeights(5, 1), 0.6);
    expect(thinned.filter((height) => height === 0)).toHaveLength(2);
    expect(thinned.filter((height) => height === 1)).toHaveLength(3);
  });

  it('grows a cleared tile back as saplings side by side, which grow up together', () => {
    const cleared = treeHeightsAfter(initialTreeHeights(5, 1), 0);
    expect(total(cleared)).toBe(0);
    const saplings = treeHeightsAfter(cleared, 0.2);
    expect(saplings.every((height) => height > 0 && height < 0.5)).toBe(true);
    const youngTrees = treeHeightsAfter(saplings, 0.6);
    expect(youngTrees.every((height) => height > 0.5 && height < 1)).toBe(true);
    expect(treeHeightsAfter(youngTrees, 1)).toEqual([1, 1, 1, 1, 1]);
  });

  it('keeps the wood standing within half a tree of what the share asks for', () => {
    let heights = initialTreeHeights(6, 1);
    for (const share of [0.9, 0.7, 0.4, 0.45, 0.6, 0.3, 0.8]) {
      heights = treeHeightsAfter(heights, share);
      expect(Math.abs(total(heights) - share * 6)).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });
});
