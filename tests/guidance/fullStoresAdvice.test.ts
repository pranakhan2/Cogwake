// A producer brought in by road, whose road ends at a full storehouse: far
// storehouses may still long-haul its goods, but nothing comes in by the
// road, so the goal card offers a depot the road serves too.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import { adviceWhenRoadEndsAtFullStores } from '../../src/interface/guidance/storesAdvice';
import { isInCartReachOnlyByRoad } from '../../src/interface/guidance/travelReach';
import type { RoadTile } from '../../src/simulation';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const cartRangeTiles = Math.floor(gameData.roads.carts.rangeSeconds * gameData.roads.carts.pace.offRoadTilesPerSecond);
const capacity = gameData.buildings.depot.storageCapacityPerResource;

/** A lumber camp just beyond the depot's carts, and a road between them. */
function campAtTheEndOfARoad(woodInDepot: number) {
  const state = createSmallWorld();
  const depot = build(state, 'depot', 5, 5, { wood: woodInDepot, stone: 100 });
  const campColumn = 5 + cartRangeTiles + 4;
  const camp = build(state, 'lumberCamp', campColumn, 5);
  const roads = state.roads.tilesByKey as Record<string, RoadTile>;
  for (let column = 6; column < campColumn; column += 1) {
    roads[`${column},5`] = { tile: { column, row: 5 }, islandId: homeIslandId, level: 1, isBridge: false };
  }
  state.roads.revision += 1;
  return { state, depot, camp };
}

describe('a road that ends at full stores', () => {
  it('asks for another depot, on ground only the road brings within reach', () => {
    const { state, depot, camp } = campAtTheEndOfARoad(capacity);
    expect(isInCartReachOnlyByRoad(state, gameData, depot.tile, camp.tile)).toBe(true);
    const advice = adviceWhenRoadEndsAtFullStores(state, gameData, [camp]);
    expect(advice?.id).toBe('storesFull');
    const action = advice?.action;
    if (action?.kind !== 'build') {
      throw new Error('expected a depot to build');
    }
    expect(action.buildingKind).toBe('depot');
    const [site] = suggestedSites(state, gameData, action);
    expect(site !== undefined && isInCartReachOnlyByRoad(state, gameData, site, camp.tile)).toBe(true);
  });

  it('says nothing while the depot has room', () => {
    const { state, camp } = campAtTheEndOfARoad(capacity / 2);
    expect(adviceWhenRoadEndsAtFullStores(state, gameData, [camp])).toBeNull();
  });
});
