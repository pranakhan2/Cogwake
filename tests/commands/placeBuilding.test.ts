import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { findPlacementRefusal } from '../../src/simulation/commands/placementRules';
import { islandStorageTotals } from '../../src/simulation/economy/islandStorage';
import type { GameState, TileCoordinate } from '../../src/simulation/GameState';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { allCoordinatesOf } from '../../src/simulation/world/tileMap';
import {
  createGameWithEverythingUnlocked,
  findFreeTile,
  findFreeTileOfTerrain,
  homeDepot,
  homeIsland,
  ironIsland,
  isNextTo,
  placeFinished,
  requireValue,
  setStorage,
  terrainAt,
  testSeed,
  touchesOceanAlongAnEdge,
} from '../helpers/testWorld';

function place(state: GameState, buildingKind: Parameters<typeof findPlacementRefusal>[2], tile: TileCoordinate) {
  return placeBuilding(state, gameData, { kind: 'placeBuilding', buildingKind, tile });
}

function refusalReasonOf(result: ReturnType<typeof placeBuilding>): string | null {
  return result.succeeded ? null : result.refusal.reason;
}

function harbourSiteOn(state: GameState, island: ReturnType<typeof homeIsland>): TileCoordinate {
  return findFreeTile(
    state,
    island,
    (coordinate) => terrainAt(state, coordinate) === 'shore' && touchesOceanAlongAnEdge(state, coordinate),
  );
}

describe('placeBuilding', () => {
  it('places the building, records it on its tile and returns its id', () => {
    const state = createGameWithEverythingUnlocked();
    const tile = findFreeTileOfTerrain(state, homeIsland(state), 'grass');
    const result = place(state, 'cottage', tile);
    expect(result.succeeded).toBe(true);
    const createdId = result.succeeded ? result.createdId : null;
    const building = requireValue(createdId === null ? undefined : state.buildings[createdId], 'new cottage');
    expect(building.kind).toBe('cottage');
    expect(building.tile).toEqual(tile);
    expect(state.map.tiles[tile.row * state.map.widthTiles + tile.column]?.buildingId).toBe(building.id);
  });

  it('pays the construction cost from the island storage', () => {
    const state = createGameWithEverythingUnlocked();
    const woodBefore = homeDepot(state).storage.wood ?? 0;
    place(state, 'cottage', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
    expect(homeDepot(state).storage.wood).toBe(woodBefore - (gameData.buildings.cottage.constructionCost.wood ?? 0));
  });

  it('refuses a building whose milestone has not been reached', () => {
    const state = createNewGame(testSeed);
    const result = place(state, 'harbour', harbourSiteOn(state, homeIsland(state)));
    expect(refusalReasonOf(result)).toBe('buildingLocked');
  });

  it('refuses a tile off the map', () => {
    const state = createGameWithEverythingUnlocked();
    expect(refusalReasonOf(place(state, 'cottage', { column: -1, row: 3 }))).toBe('tileOutsideMap');
    expect(refusalReasonOf(place(state, 'cottage', { column: 1.5, row: 3 }))).toBe('tileOutsideMap');
  });

  it('never builds on ocean', () => {
    const state = createGameWithEverythingUnlocked();
    expect(refusalReasonOf(place(state, 'depot', { column: 0, row: 0 }))).toBe('terrainNotAllowed');
  });

  it('only builds on the terrain the building allows (a farm needs fertile soil)', () => {
    const state = createGameWithEverythingUnlocked();
    const grass = findFreeTileOfTerrain(state, homeIsland(state), 'grass');
    expect(refusalReasonOf(place(state, 'farm', grass))).toBe('terrainNotAllowed');
    const soil = findFreeTileOfTerrain(state, homeIsland(state), 'fertileSoil');
    expect(place(state, 'farm', soil).succeeded).toBe(true);
  });

  it('allows only one building per tile', () => {
    const state = createGameWithEverythingUnlocked();
    expect(refusalReasonOf(place(state, 'cottage', homeDepot(state).tile))).toBe('tileOccupied');
  });

  it('does not build across track', () => {
    const state = createGameWithEverythingUnlocked();
    const tile = findFreeTileOfTerrain(state, homeIsland(state), 'grass');
    const railway = createEmptyLoopRailway(homeIsland(state).id);
    railway.track[`${tile.column},${tile.row}`] = { tile, railLevel: 0, isBridge: false, hasLevelCrossing: false, exitEdges: ['east'] };
    state.railways[railway.islandId] = railway;
    expect(refusalReasonOf(place(state, 'cottage', tile))).toBe('tileHasTrack');
  });

  it('does not build on a road, or on tiles promised to works under way', () => {
    const state = createGameWithEverythingUnlocked();
    const grassTiles = allCoordinatesOf(state.map).filter((tile) => terrainAt(state, tile) === 'grass' && findPlacementRefusal(state, gameData, 'cottage', tile) === null);
    const roadTile = requireValue(grassTiles[0], 'a grass tile');
    const reservedTile = requireValue(grassTiles[1], 'another grass tile');
    state.roads.tilesByKey[`${roadTile.column},${roadTile.row}`] = { tile: roadTile, islandId: homeIsland(state).id, level: 0, isBridge: false };
    expect(refusalReasonOf(place(state, 'cottage', roadTile))).toBe('tileHasRoad');
    state.works['works-test'] = {
      id: 'works-test',
      kind: 'road',
      islandId: homeIsland(state).id,
      paidByIslandId: homeIsland(state).id,
      remainingSteps: [{ tiles: [reservedTile], routeTiles: [reservedTile], workRequiredSeconds: 1, cost: {}, branchOrBridgeTiles: 0 }],
      stepsFinished: 0,
      workDoneOnStepSeconds: 0,
      builderWorkerIds: [],
    };
    expect(refusalReasonOf(place(state, 'cottage', reservedTile))).toBe('tileReserved');
  });

  it('builds a lumber camp only on or next to forest', () => {
    const state = createGameWithEverythingUnlocked();
    const island = homeIsland(state);
    const farFromForest = findFreeTile(
      state,
      island,
      (coordinate) => terrainAt(state, coordinate) === 'grass' && !isNextTo(state, coordinate, 'forest'),
    );
    expect(refusalReasonOf(place(state, 'lumberCamp', farFromForest))).toBe('requiredTerrainNotNearby');
    const besideForest = findFreeTile(
      state,
      island,
      (coordinate) => terrainAt(state, coordinate) === 'grass' && isNextTo(state, coordinate, 'forest'),
    );
    expect(place(state, 'lumberCamp', besideForest).succeeded).toBe(true);
  });

  it('builds a harbour only on shore touching the ocean along an edge', () => {
    const state = createGameWithEverythingUnlocked();
    const island = homeIsland(state);
    expect(refusalReasonOf(place(state, 'harbour', findFreeTileOfTerrain(state, island, 'grass')))).toBe(
      'terrainNotAllowed',
    );
    const shoreTouchingOceanOnlyAtACorner = requireValue(
      allCoordinatesOf(state.map).find(
        (coordinate) => terrainAt(state, coordinate) === 'shore' && !touchesOceanAlongAnEdge(state, coordinate),
      ),
      'shore touching ocean only at a corner',
    );
    expect(refusalReasonOf(place(state, 'harbour', shoreTouchingOceanOnlyAtACorner))).toBe('mustTouchOcean');
    expect(place(state, 'harbour', harbourSiteOn(state, island)).succeeded).toBe(true);
  });

  it('refuses when the island cannot afford it, saying what is missing', () => {
    const state = createGameWithEverythingUnlocked();
    setStorage(homeDepot(state), { wood: 3 });
    const result = place(state, 'cottage', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
    expect(result).toEqual({ succeeded: false, refusal: { reason: 'cannotAfford', missingResources: { wood: 7 } } });
    expect(homeDepot(state).storage).toEqual({ wood: 3 });
  });

  it('counts depots and harbours together as island storage', () => {
    const state = createGameWithEverythingUnlocked();
    const island = homeIsland(state);
    const harbour = placeFinished(state, 'harbour', harbourSiteOn(state, island));
    setStorage(homeDepot(state), { wood: 15, stone: 5 });
    setStorage(harbour, { wood: 10, stone: 20 });
    const result = place(state, 'smelter', findFreeTileOfTerrain(state, island, 'grass'));
    expect(result.succeeded).toBe(true);
    expect(islandStorageTotals(state, gameData, island.id)).toEqual({ wood: 5, stone: 5 });
  });

  it('pays for other buildings only from storage on their own island', () => {
    const state = createGameWithEverythingUnlocked();
    const result = place(state, 'cottage', findFreeTileOfTerrain(state, ironIsland(state), 'grass'));
    expect(refusalReasonOf(result)).toBe('cannotAfford');
  });

  it('lets a harbour be paid for from another island, so the iron island can be reached', () => {
    const state = createGameWithEverythingUnlocked();
    const woodBefore = homeDepot(state).storage.wood ?? 0;
    const result = place(state, 'harbour', harbourSiteOn(state, ironIsland(state)));
    expect(result.succeeded).toBe(true);
    expect(homeDepot(state).storage.wood).toBe(woodBefore - (gameData.buildings.harbour.constructionCost.wood ?? 0));
  });

  it('tells what the home island still lacks when it cannot yet pay for a harbour on the iron island', () => {
    const state = createGameWithEverythingUnlocked();
    setStorage(homeDepot(state), { wood: 25, stone: 100 });
    const result = place(state, 'harbour', harbourSiteOn(state, ironIsland(state)));
    const harbourWood = gameData.buildings.harbour.constructionCost.wood ?? 0;
    expect(result).toEqual({
      succeeded: false,
      refusal: { reason: 'cannotAfford', missingResources: { wood: harbourWood - 25 } },
    });
  });

  it('opens a construction site that provides nothing until it is built', () => {
    const state = createGameWithEverythingUnlocked();
    const result = place(state, 'cottage', findFreeTileOfTerrain(state, homeIsland(state), 'grass'));
    const site = requireValue(result.succeeded && result.createdId ? state.buildings[result.createdId] : null, 'cottage');
    expect(site.construction).toEqual({
      workDoneSeconds: 0,
      workRequiredSeconds: gameData.buildings.cottage.constructionWorkSeconds,
      builderWorkerIds: [],
    });
    expect(site.housing?.residentWorkerIds).toEqual([]);
    expect(Object.keys(state.workers)).toHaveLength(0);
  });

  it('gives producers a production state and other buildings none', () => {
    const state = createGameWithEverythingUnlocked();
    const soil = findFreeTileOfTerrain(state, homeIsland(state), 'fertileSoil');
    const farmResult = place(state, 'farm', soil);
    const farm = requireValue(farmResult.succeeded && farmResult.createdId ? state.buildings[farmResult.createdId] : null, 'farm');
    expect(farm.production).toEqual({
      progressSeconds: 0,
      inputsTakenForCurrentCycle: false,
      completedCycles: 0,
      stall: 'noWorkersOnSite',
    });
    expect(homeDepot(state).production).toBeNull();
  });
});
