// Development only: the steps the preview worlds are built from. Buildings,
// track and roads go through the real simulation's commands; only finishing
// construction, filling beds and topping up stock are written directly, to
// skip the waiting.

import type { BuildingKind, ResourceAmounts } from '../../game-data';
import {
  completeConstruction,
  findPlacementRefusal,
  moveResidentsIn,
  type Building,
  type GameState,
  type IslandId,
  type Simulation,
  type TileCoordinate,
} from '../../simulation';

export type Finish = 'finishAtOnce' | 'leaveUnfinished';

/** Places the building; unless asked to leave it a site, finishes it and fills a cottage's beds. */
export function placeAt(simulation: Simulation, kind: BuildingKind, tile: TileCoordinate, finish: Finish = 'finishAtOnce'): string | null {
  const { state, gameData } = simulation;
  const result = simulation.submit({ kind: 'placeBuilding', buildingKind: kind, tile });
  const building = result.succeeded && result.createdId !== null ? state.buildings[result.createdId] : undefined;
  if (building === undefined) {
    return null;
  }
  if (finish === 'finishAtOnce') {
    completeConstruction(state, gameData, building);
    moveResidentsIn(state, building, gameData.buildings[kind].housing?.residentCount ?? 0);
  }
  return building.id;
}

/** Places the building on the valid tile nearest `near` and returns its id, or null if nowhere fits. */
export function placeNear(
  simulation: Simulation,
  kind: BuildingKind,
  islandId: IslandId,
  near: TileCoordinate,
  finish: Finish = 'finishAtOnce',
  isAllowed: (tile: TileCoordinate) => boolean = () => true,
): string | null {
  const { state, gameData } = simulation;
  let best: TileCoordinate | null = null;
  let bestDistance = Infinity;
  forEachTileOnIsland(state, islandId, (tile) => {
    const distance = Math.hypot(tile.column - near.column, tile.row - near.row);
    if (distance < bestDistance && isAllowed(tile) && findPlacementRefusal(state, gameData, kind, tile) === null) {
      best = tile;
      bestDistance = distance;
    }
  });
  return best === null ? null : placeAt(simulation, kind, best, finish);
}

/** Places the building on the valid tile farthest from every existing building on the island. */
export function placeFarFromEverything(simulation: Simulation, kind: BuildingKind, islandId: IslandId): string | null {
  const { state, gameData } = simulation;
  const others = Object.values(state.buildings).filter((building) => building.islandId === islandId);
  const distanceToNearest = (tile: TileCoordinate) =>
    Math.min(...others.map((other) => Math.max(Math.abs(other.tile.column - tile.column), Math.abs(other.tile.row - tile.row))));
  let best: TileCoordinate | null = null;
  let bestDistance = -1;
  forEachTileOnIsland(state, islandId, (tile) => {
    const distance = distanceToNearest(tile);
    if (distance > bestDistance && findPlacementRefusal(state, gameData, kind, tile) === null) {
      best = tile;
      bestDistance = distance;
    }
  });
  return best === null ? null : placeAt(simulation, kind, best);
}

export function forEachTileOnIsland(state: GameState, islandId: IslandId, visit: (tile: TileCoordinate) => void): void {
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      if (state.map.tiles[row * state.map.widthTiles + column]?.islandId === islandId) {
        visit({ column, row });
      }
    }
  }
}

export function advanceTicks(simulation: Simulation, ticks: number): void {
  const secondsPerTick = 1 / simulation.gameData.simulation.ticksPerSecond;
  for (let tick = 0; tick < ticks; tick += 1) {
    simulation.advance(secondsPerTick);
  }
}

/** Runs the world until every works under way is built, or the time allowed runs out. */
export function advanceUntilWorksAreBuilt(simulation: Simulation, mostTicks: number): void {
  const ticksPerCheck = 50;
  for (let ticks = 0; ticks < mostTicks && Object.keys(simulation.state.works).length > 0; ticks += ticksPerCheck) {
    advanceTicks(simulation, ticksPerCheck);
  }
}

export function firstBuildingOfKind(state: GameState, kind: BuildingKind): Building {
  const building = Object.values(state.buildings).find((candidate) => candidate.kind === kind);
  if (building === undefined) {
    throw new Error(`The preview world has no ${kind}`);
  }
  return building;
}

export function addStock(building: Building | undefined, amounts: ResourceAmounts): void {
  if (building !== undefined) {
    building.storage = { ...building.storage, ...amounts };
  }
}

export function offsetTile(tile: TileCoordinate, columns: number, rows: number): TileCoordinate {
  return { column: tile.column + columns, row: tile.row + rows };
}
