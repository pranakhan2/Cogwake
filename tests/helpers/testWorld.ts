// Helpers that set up and search game states for the tests.

import { gameData, type GameData, type ResourceAmounts, type TerrainKind } from '../../src/game-data';
import type { Building, GameState, Island, TileCoordinate } from '../../src/simulation/GameState';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { allCoordinatesOf, allNeighboursOf, edgeNeighboursOf, tileAt } from '../../src/simulation/world/tileMap';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { completeConstruction } from '../../src/simulation/economy/constructionSystem';
import { placeBuilding } from '../../src/simulation/commands/placeBuilding';
import { moveResidentsIn } from '../../src/simulation/population/housing';
import type { BuildingKind } from '../../src/game-data';

export const testSeed = 1234;

/** A new game with every milestone completed, so any building may be placed. */
export function createGameWithEverythingUnlocked(seed = testSeed, data: GameData = gameData): GameState {
  const state = createNewGame(seed, data);
  state.progression.completedMilestoneIds = data.milestones.map((milestone) => milestone.id);
  return state;
}

export function homeIsland(state: GameState): Island {
  return requireValue(state.islands[islandIdFor('home')], 'home island');
}

export function ironIsland(state: GameState): Island {
  return requireValue(state.islands[islandIdFor('iron')], 'iron island');
}

export function homeDepot(state: GameState): Building {
  return requireValue(
    Object.values(state.buildings).find((building) => building.kind === 'depot'),
    'home depot',
  );
}

export function terrainAt(state: GameState, coordinate: TileCoordinate): TerrainKind {
  return tileAt(state.map, coordinate)?.terrain ?? 'ocean';
}

/** The first free tile, row by row, on the island that satisfies `isWanted`. */
export function findFreeTile(
  state: GameState,
  island: Island,
  isWanted: (coordinate: TileCoordinate) => boolean,
): TileCoordinate {
  const found = allCoordinatesOf(state.map).find((coordinate) => {
    const tile = tileAt(state.map, coordinate);
    return tile?.islandId === island.id && tile.buildingId === null && isWanted(coordinate);
  });
  return requireValue(found, 'a matching free tile');
}

export function findFreeTileOfTerrain(state: GameState, island: Island, terrain: TerrainKind): TileCoordinate {
  return findFreeTile(state, island, (coordinate) => terrainAt(state, coordinate) === terrain);
}

export function isNextTo(state: GameState, coordinate: TileCoordinate, terrain: TerrainKind): boolean {
  return allNeighboursOf(state.map, coordinate).some((neighbour) => terrainAt(state, neighbour) === terrain);
}

export function touchesOceanAlongAnEdge(state: GameState, coordinate: TileCoordinate): boolean {
  return edgeNeighboursOf(state.map, coordinate).some((neighbour) => terrainAt(state, neighbour) === 'ocean');
}

export function setStorage(building: Building, contents: ResourceAmounts): void {
  building.storage = { ...contents };
}

export function requireValue<Value>(value: Value | undefined | null, description: string): Value {
  if (value === undefined || value === null) {
    throw new Error(`Test setup could not find ${description}`);
  }
  return value;
}

/** Skips the wait for a construction site: it becomes the finished building at once. */
export function finishConstruction(state: GameState, building: Building, data: GameData = gameData): Building {
  completeConstruction(state, data, building);
  return building;
}

/**
 * Places the building through the placeBuilding command (paying for it),
 * finishes it at once and, for a cottage, fills its beds, skipping the wait
 * for builders and settlers.
 */
export function placeFinished(state: GameState, buildingKind: BuildingKind, tile: TileCoordinate, data: GameData = gameData): Building {
  const result = placeBuilding(state, data, { kind: 'placeBuilding', buildingKind, tile });
  const site = requireValue(result.succeeded && result.createdId ? state.buildings[result.createdId] : null, buildingKind);
  finishConstruction(state, site, data);
  moveResidentsIn(state, site, data.buildings[buildingKind].housing?.residentCount ?? 0);
  return site;
}
