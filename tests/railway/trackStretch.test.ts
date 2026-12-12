// Drag-to-erase for track: the player marks where to start and stop, and the
// stretch of track between, along the rails, is what the removal rules would
// take up, with its refund (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import { trackStretchBetween } from '../../src/simulation/railway/trackStretch';
import { at, flatGround, lay, path, rectangleLoop, settings } from './railwayTestGround';

/** Track cost from the settings, so the tests follow the balance: plain tiles and bridge tiles. */
function trackCost(plainTiles: number, bridgeTiles = 0, share = 1): Record<string, number> {
  const cost: Record<string, number> = {};
  for (const [amounts, tiles] of [[settings.trackCostPerTile, plainTiles], [settings.bridgeCostPerTile, bridgeTiles]] as const) {
    for (const [resource, amount] of Object.entries(amounts)) {
      cost[resource] = (cost[resource] ?? 0) + (amount ?? 0) * tiles * share;
    }
  }
  return Object.fromEntries(Object.entries(cost).map(([resource, amount]) => [resource, Math.floor(amount)]).filter(([, amount]) => amount !== 0));
}

describe('the stretch of track between two marked tiles', () => {
  it('follows the rails round a bend to the end of the line, with the refund', () => {
    const railway = lay(flatGround(12, 8), {}, path([1, 1], [8, 1], [8, 5]));
    const stretch = trackStretchBetween(railway, at(6, 1), at(8, 5), settings);
    expect(stretch.refusal).toBeNull();
    expect(stretch.tilesToRemove).toHaveLength(7);
    expect(stretch.refund).toEqual(trackCost(7, 0, settings.trackRefundFraction));
  });

  it('opens a loop the shorter way round between the marks', () => {
    const railway = lay(flatGround(12, 10), {}, rectangleLoop(2, 2, 8, 6));
    const stretch = trackStretchBetween(railway, at(4, 2), at(6, 2), settings);
    expect(stretch.refusal).toBeNull();
    expect(stretch.tilesToRemove).toEqual([at(4, 2), at(5, 2), at(6, 2)]);
  });

  it('names why a stretch from the middle of an open line cannot come up', () => {
    const railway = lay(flatGround(12, 4), {}, path([1, 1], [10, 1]));
    expect(trackStretchBetween(railway, at(4, 1), at(6, 1), settings).refusal).toMatchObject({ reason: 'wouldSplitRailway' });
  });
});
