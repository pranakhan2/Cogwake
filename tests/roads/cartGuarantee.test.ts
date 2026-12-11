// The opening needs no roads, and roads are what reach farther: on every
// generated world (waterways carved, heights generated), a lumber camp beside
// the nearest forest and a farm on the nearest fertile soil within the old
// four-tile reach of the depot are served by the depot's carts with no road
// at all; and quarry sites beyond the carts' reach off-road come into reach
// once the road suggested for them is laid.

import { describe, expect, it } from 'vitest';
import type { TerrainKind } from '../../src/game-data';
import type { CartPlace } from '../../src/simulation/roads/cartPlaces';
import { CartReachCache } from '../../src/simulation/roads/cartReach';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { suggestRoad } from '../../src/simulation/roads/roadSuggestion';
import { createEmptyRoadNetwork } from '../../src/simulation/roads/roadState';
import { quickestPath } from '../../src/simulation/roads/travelSearch';
import { allCoordinatesOf, allNeighboursOf, chebyshevDistanceTiles, tileAt } from '../../src/simulation/world/tileMap';
import type { TileCoordinate, TileMap } from '../../src/simulation/world/worldState';
import { generatedLand, homeIslandId, testSeeds } from '../terrain/generatedLand';
import { settings } from './roadTestGround';

/** The old catchment radius every opening was planned around. */
const oldReachTiles = 4;
const distantSiteTiles = { nearest: 8, farthest: 16 };
const distantSitesTried = 4;

function sitesBeside(map: TileMap, depotTile: TileCoordinate, allowed: readonly TerrainKind[], beside: TerrainKind): TileCoordinate[] {
  return allCoordinatesOf(map)
    .filter((tile) => {
      const mapTile = tileAt(map, tile);
      return (
        mapTile?.islandId === homeIslandId &&
        mapTile.buildingId === null &&
        allowed.includes(mapTile.terrain) &&
        [tile, ...allNeighboursOf(map, tile)].some((near) => tileAt(map, near)?.terrain === beside)
      );
    })
    .sort((first, second) => chebyshevDistanceTiles(first, depotTile) - chebyshevDistanceTiles(second, depotTile));
}

function workplace(map: TileMap, id: string, tile: TileCoordinate): CartPlace {
  const index = tile.row * map.widthTiles + tile.column;
  const mapTile = map.tiles[index];
  if (mapTile !== undefined) {
    map.tiles[index] = { ...mapTile, buildingId: id };
  }
  return { id, islandId: homeIslandId, tile, role: 'workplace', storage: {}, capacityPerResource: 10, offers: [], wants: {}, hasTrainService: false };
}

let unservedSitesBroughtIntoReach = 0;

describe('the opening needs no roads, and roads reach farther', () => {
  it.each(testSeeds)('on generated world %i', (seed) => {
    const { game, map, heights } = generatedLand(seed);
    const depotBuilding = Object.values(game.buildings)[0];
    expect(depotBuilding).toBeDefined();
    const depotTile = depotBuilding?.tile ?? { column: 0, row: 0 };
    const depot: CartPlace = { ...workplace(map, depotBuilding?.id ?? 'depot', depotTile), role: 'storehouse', capacityPerResource: 200 };
    const withinOldReach = (tile: TileCoordinate) => chebyshevDistanceTiles(tile, depotTile) <= oldReachTiles;
    const campTile = sitesBeside(map, depotTile, ['grass', 'forest'], 'forest').find(withinOldReach);
    const farmTile = sitesBeside(map, depotTile, ['fertileSoil'], 'fertileSoil').find(withinOldReach);
    expect(campTile).toBeDefined();
    expect(farmTile).toBeDefined();
    const camp = workplace(map, 'lumberCamp', campTile ?? depotTile);
    const farm = workplace(map, 'farm', farmTile ?? depotTile);
    const world = { map, heights, roads: createEmptyRoadNetwork(), railways: {} };
    const cache = new CartReachCache(settings);
    const places = [depot, camp, farm];
    const view = cache.view(world, places);
    expect(view.tripSeconds(depot, camp)).not.toBeNull();
    expect(view.tripSeconds(depot, farm)).not.toBeNull();

    const distant = sitesBeside(map, depotTile, ['grass', 'rock'], 'rock')
      .filter((tile) => chebyshevDistanceTiles(tile, depotTile) >= distantSiteTiles.nearest && chebyshevDistanceTiles(tile, depotTile) <= distantSiteTiles.farthest)
      .slice(0, distantSitesTried);
    let broughtIntoReach = 0;
    for (const [index, tile] of distant.entries()) {
      const quarry = workplace(map, `quarry-${index}`, tile);
      places.push(quarry);
      const before = cache.view(world, places);
      const sameSideOfWater = quickestPath(before.grid(homeIslandId), depotTile, tile, settings.carts.pace) !== null;
      if (before.tripSeconds(depot, quarry) !== null || !sameSideOfWater) {
        continue;
      }
      const suggestion = suggestRoad(before, { map, heights, railways: {} }, quarry, settings);
      expect(suggestion?.bringsIntoRange).toBe(true);
      expect(layRoad({ map, heights, railways: {} }, world.roads, suggestion?.routeTiles ?? [], settings).laid).toBe(true);
      expect(cache.view(world, places).tripSeconds(depot, quarry)).not.toBeNull();
      broughtIntoReach += 1;
    }
    unservedSitesBroughtIntoReach += broughtIntoReach;
  });
});

describe('across all the generated worlds', () => {
  it('roads brought many distant quarry sites into reach', () => {
    expect(unservedSitesBroughtIntoReach).toBeGreaterThanOrEqual(testSeeds.length);
  });
});
