import { describe, expect, it } from 'vitest';
import { gameData, type IslandRole } from '../../src/game-data';
import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { generateWorld, islandIdFor } from '../../src/simulation/world/generateWorld';
import { harbourSitesFacing } from '../../src/simulation/world/harbourSites';
import {
  allCoordinatesOf,
  allNeighboursOf,
  chebyshevDistanceTiles,
  edgeNeighboursOf,
  tileAt,
} from '../../src/simulation/world/tileMap';
import { findPlacementRefusal, secondsTo, travelGridOf, travelReachFrom } from '../../src/simulation';
import { generatedGame, seedsForThisRun } from '../helpers/generatedWorlds';
import { terrainAt } from '../helpers/testWorld';

const seedsToCheck = seedsForThisRun(Array.from({ length: 15 }, (_, index) => index * 7919 + 1));

function tilesOfIsland(state: GameState, role: IslandRole): TileCoordinate[] {
  return allCoordinatesOf(state.map).filter((coordinate) => tileAt(state.map, coordinate)?.islandId === islandIdFor(role));
}

function countTerrain(state: GameState, role: IslandRole, terrain: string): number {
  return tilesOfIsland(state, role).filter((coordinate) => terrainAt(state, coordinate) === terrain).length;
}

describe('world generation', () => {
  it('is deterministic: the same seed always gives the same world', () => {
    expect(generateWorld(99, gameData)).toEqual(generateWorld(99, gameData));
    expect(createNewGame(99)).toEqual(createNewGame(99));
  });

  it('gives different worlds for different seeds', () => {
    expect(generateWorld(1, gameData).map).not.toEqual(generateWorld(2, gameData).map);
  });

  it('makes a map of the configured size', () => {
    const { map } = generateWorld(5, gameData);
    const { mapWidthTiles, mapHeightTiles } = gameData.worldGeneration;
    expect(map.widthTiles).toBe(mapWidthTiles);
    expect(map.heightTiles).toBe(mapHeightTiles);
    expect(map.tiles).toHaveLength(mapWidthTiles * mapHeightTiles);
  });

  it.each(seedsToCheck)('has a home, an iron, a coal, a clay, a copper and a sky island (seed %i)', (seed) => {
    const state = generatedGame(seed);
    expect(Object.values(state.islands).map((island) => island.role).sort()).toEqual(['clay', 'coal', 'copper', 'home', 'iron', 'sky']);
  });

  it.each(seedsToCheck)('guarantees the minimum amount of each required terrain (seed %i)', (seed) => {
    const state = generatedGame(seed);
    for (const islandSettings of gameData.worldGeneration.islands) {
      for (const patch of islandSettings.terrainPatches) {
        expect(countTerrain(state, islandSettings.role, patch.terrain)).toBeGreaterThanOrEqual(patch.minimumTiles);
      }
    }
  });

  it.each(seedsToCheck)('puts a lumber camp site and a farm site within the home depot\'s cart reach (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
    expect(depot).toBeDefined();
    const homeId = islandIdFor('home');
    const reach = travelReachFrom(travelGridOf(state, gameData, homeId), depot?.tile ?? { column: 0, row: 0 }, gameData.roads.carts.pace, gameData.roads.carts.rangeSeconds);
    const servedSiteFor = (kind: 'lumberCamp' | 'farm') =>
      tilesOfIsland(state, 'home').some((tile) => findPlacementRefusal(state, gameData, kind, tile) === null && secondsTo(reach, tile) !== null);
    expect(servedSiteFor('lumberCamp')).toBe(true);
    expect(servedSiteFor('farm')).toBe(true);
  });

  it.each(seedsToCheck.slice(0, 5))('stores a height for every tile and the waterways it carved (seed %i)', (seed) => {
    const state = generatedGame(seed);
    expect(state.heights.widthTiles).toBe(state.map.widthTiles);
    expect(state.heights.levels).toHaveLength(state.map.widthTiles * state.map.heightTiles);
    expect(Array.isArray(state.waterways)).toBe(true);
  });

  it.each(seedsToCheck)('puts no iron on the home island and no fertile soil on the iron island (seed %i)', (seed) => {
    const state = generatedGame(seed);
    expect(countTerrain(state, 'home', 'ironOreDeposit')).toBe(0);
    expect(countTerrain(state, 'iron', 'fertileSoil')).toBe(0);
  });

  it.each(seedsToCheck)('separates the islands by open ocean (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const homeTiles = tilesOfIsland(state, 'home');
    const ironTiles = tilesOfIsland(state, 'iron');
    // A loop, not Math.min(...all pairs): the large islands make over a million pairs.
    let closestDistance = Infinity;
    for (const home of homeTiles) {
      for (const iron of ironTiles) {
        closestDistance = Math.min(closestDistance, chebyshevDistanceTiles(home, iron));
      }
    }
    expect(closestDistance).toBeGreaterThan(gameData.worldGeneration.minimumOceanGapTiles);
  });

  it.each(seedsToCheck)('makes each island one connected landmass, its waterways aside (seed %i)', (seed) => {
    const state = generatedGame(seed);
    for (const role of ['home', 'iron'] as const) {
      const islandTiles = tilesOfIsland(state, role);
      const key = (coordinate: TileCoordinate) => `${coordinate.column},${coordinate.row}`;
      // A waterway crossing the island splits the land, not the island: bridges join it again.
      const waterwayKeys = state.waterways.filter((waterway) => waterway.islandId === islandIdFor(role)).flatMap((waterway) => waterway.waterTiles.map(key));
      const onIsland = new Set([...islandTiles.map(key), ...waterwayKeys]);
      const reached = new Set<string>();
      const toVisit = islandTiles.slice(0, 1);
      for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
        if (!reached.has(key(next))) {
          reached.add(key(next));
          toVisit.push(...edgeNeighboursOf(state.map, next).filter((neighbour) => onIsland.has(key(neighbour))));
        }
      }
      expect(islandTiles.every((tile) => reached.has(key(tile)))).toBe(true);
    }
  });

  it.each(seedsToCheck)('rings every island with shore, or the sky island with cliff, and only the coast is either; waterway banks keep their land (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const waterwayKeys = new Set(state.waterways.flatMap((waterway) => waterway.waterTiles.map((tile) => `${tile.column},${tile.row}`)));
    const coastOf = (tile: TileCoordinate) => (tileAt(state.map, tile)?.islandId === islandIdFor('sky') ? 'cliff' : 'shore');
    // Gathered and checked once: an expectation for every tile of the map is slow.
    const misplaced = allCoordinatesOf(state.map).filter((coordinate) => {
      const terrain = terrainAt(state, coordinate);
      const neighbours = allNeighboursOf(state.map, coordinate);
      const touchesOcean = neighbours.some((neighbour) => terrainAt(state, neighbour) === 'ocean');
      const onABank = neighbours.some((neighbour) => waterwayKeys.has(`${neighbour.column},${neighbour.row}`));
      return terrain !== 'ocean' && !onABank && (terrain === coastOf(coordinate)) !== touchesOcean;
    });
    expect(misplaced).toEqual([]);
  });

  it.each(seedsToCheck)('keeps the map edge as ocean (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const edgeTiles = allCoordinatesOf(state.map).filter(
      (coordinate) =>
        coordinate.column === 0 ||
        coordinate.row === 0 ||
        coordinate.column === state.map.widthTiles - 1 ||
        coordinate.row === state.map.heightTiles - 1,
    );
    expect(edgeTiles.every((coordinate) => terrainAt(state, coordinate) === 'ocean')).toBe(true);
  });

  it.each(seedsToCheck)('offers harbour sites on each island facing the other (seed %i)', (seed) => {
    const state = generatedGame(seed);
    const home = state.islands[islandIdFor('home')];
    const iron = state.islands[islandIdFor('iron')];
    if (home === undefined || iron === undefined) {
      throw new Error('missing island');
    }
    const lookup = (coordinate: TileCoordinate) => terrainAt(state, coordinate);
    const minimum = gameData.worldGeneration.islands[0]?.minimumHarbourSitesFacingOtherIsland ?? 1;
    expect(
      harbourSitesFacing(state.map, tilesOfIsland(state, 'home'), home.centreTile, iron.centreTile, lookup).length,
    ).toBeGreaterThanOrEqual(minimum);
    expect(
      harbourSitesFacing(state.map, tilesOfIsland(state, 'iron'), iron.centreTile, home.centreTile, lookup).length,
    ).toBeGreaterThanOrEqual(minimum);
  });
});

describe('a new game', () => {
  it('starts with one depot on the home island, holding the starting stock', () => {
    const state = createNewGame(17);
    const buildings = Object.values(state.buildings);
    expect(buildings).toHaveLength(1);
    const [depot] = buildings;
    expect(depot?.kind).toBe('depot');
    expect(depot?.islandId).toBe(islandIdFor('home'));
    expect(depot?.storage).toEqual(gameData.homeDepotStartingStock);
    expect(depot && tileAt(state.map, depot.tile)?.buildingId).toBe(depot?.id);
  });

  it('starts at tick zero with no workers, lines, routes or completed milestones', () => {
    const state = createNewGame(17);
    expect(state.tick).toBe(0);
    expect(state.seed).toBe(17);
    expect(state.workers).toEqual({});
    expect(Object.values(state.railways).every((railway) => Object.keys(railway.track).length === 0)).toBe(true);
    expect(Object.keys(state.roads.tilesByKey)).toHaveLength(0);
    expect(state.works).toEqual({});
    expect(state.seaRoutes).toEqual({});
    expect(state.progression.completedMilestoneIds).toEqual([]);
  });
});
