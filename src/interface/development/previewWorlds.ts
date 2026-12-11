// Development only: ready-made worlds that put the interface into each of
// its states for screenshots and the smoke test, opened with
// `?preview=fresh` or `?preview=established`. They are built through the
// real simulation's commands; only stock, milestone completion, finished
// construction and the first residents are written directly, to skip the
// waiting. The established world keeps one construction site with its crew
// at work, for the site inspector. Never autosaved.

import type { BuildingKind, ResourceAmounts } from '../../game-data';
import {
  completeConstruction,
  createNewGame,
  findPlacementRefusal,
  islandIdFor,
  moveResidentsIn,
  Simulation,
  type Building,
  type GameState,
  type IslandId,
  type TileCoordinate,
} from '../../simulation';
import { GameSession } from '../../session';

export type PreviewWorldName = 'fresh' | 'established';

/** A seed the simulation's own tests use, so the generated world is known to be sound. */
const previewSeed = 1234;
const ticksToSettleTheEstablishedWorld = 1500;
/** Long enough for builders to reach the deliberate construction site, short of finishing it. */
const ticksToStartTheConstructionSite = 60;

export function isPreviewWorldName(name: string | null): name is PreviewWorldName {
  return name === 'fresh' || name === 'established';
}

export function createPreviewSession(name: PreviewWorldName): GameSession {
  const simulation = new Simulation(createNewGame(previewSeed));
  if (name === 'fresh') {
    showSomeEarlyProgress(simulation.state);
  } else {
    buildEstablishedWorld(simulation);
  }
  return new GameSession(simulation, false);
}

function showSomeEarlyProgress(state: GameState): void {
  state.statistics.resourcesDeliveredToStorehouses.wood = 12;
  state.progression.currentMilestoneProgress = { achieved: 12, required: 20 };
}

/** Two islands with cottages, producers, a train line and a sea route, run for a few minutes. */
function buildEstablishedWorld(simulation: Simulation): void {
  const state = simulation.state;
  const homeId = islandIdFor('home');
  const ironId = islandIdFor('iron');
  state.progression.completedMilestoneIds = ['firstTimber', 'aRoofAndAMeal', 'ironHorse'];
  addStock(firstBuildingOfKind(state, 'depot'), { wood: 200, stone: 200, food: 160 });

  const depotTile = firstBuildingOfKind(state, 'depot').tile;
  for (const kind of ['cottage', 'cottage', 'lumberCamp', 'farm', 'cottage', 'quarry', 'lumberCamp'] as const) {
    placeNear(simulation, kind, homeId, depotTile);
  }
  const nearStation = placeNear(simulation, 'station', homeId, depotTile);
  const farStation = placeNear(simulation, 'station', homeId, offsetTile(depotTile, 7, 3));
  placeNear(simulation, 'quarry', homeId, offsetTile(depotTile, 7, 3));
  if (nearStation !== null && farStation !== null) {
    simulation.submit({ kind: 'connectStations', fromStationId: nearStation, toStationId: farStation });
  }

  const homeHarbour = placeNear(simulation, 'harbour', homeId, depotTile);
  const ironCentre = state.islands[ironId]?.centreTile ?? depotTile;
  const ironHarbour = placeNear(simulation, 'harbour', ironId, ironCentre);
  if (homeHarbour !== null && ironHarbour !== null) {
    const result = simulation.submit({ kind: 'createSeaRoute', originHarbourId: homeHarbour, destinationHarbourId: ironHarbour });
    if (result.succeeded && result.createdId !== null) {
      const routeId = result.createdId;
      simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: routeId, direction: 'outbound', resources: ['wood', 'food'] });
      simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: routeId, direction: 'return', resources: ['ironOre'] });
    }
    addStock(state.buildings[ironHarbour], { wood: 60, stone: 40 });
    state.progression.completedMilestoneIds.push('setSail');
    placeNear(simulation, 'ironMine', ironId, ironCentre);
    placeNear(simulation, 'cottage', ironId, ironCentre);
  }
  addThingsAPlayerMightGetWrong(simulation, homeId);

  advanceTicks(simulation, ticksToSettleTheEstablishedWorld);
  // Placed last and left unfinished, so the world shows a site with its crew at work.
  placeNear(simulation, 'lumberCamp', homeId, offsetTile(depotTile, -3, -3), 'leaveUnfinished');
  advanceTicks(simulation, ticksToStartTheConstructionSite);
}

function advanceTicks(simulation: Simulation, ticks: number): void {
  const secondsPerTick = 1 / simulation.gameData.simulation.ticksPerSecond;
  for (let tick = 0; tick < ticks; tick += 1) {
    simulation.advance(secondsPerTick);
  }
}

/**
 * Situations the interface must explain: a cottage too far from any job or
 * food, a farm nobody can reach whose goods nothing collects, and a station
 * beside it that no train line calls at.
 */
function addThingsAPlayerMightGetWrong(simulation: Simulation, homeId: IslandId): void {
  placeFarFromEverything(simulation, 'cottage', homeId);
  const remoteFarm = placeFarFromEverything(simulation, 'farm', homeId);
  const farmTile = remoteFarm === null ? null : simulation.state.buildings[remoteFarm]?.tile;
  if (farmTile !== undefined && farmTile !== null) {
    placeNear(simulation, 'station', homeId, farmTile);
  }
}

/** Places the building on the valid tile farthest from every existing building on the island. */
function placeFarFromEverything(simulation: Simulation, kind: BuildingKind, islandId: IslandId): string | null {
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

function forEachTileOnIsland(state: GameState, islandId: IslandId, visit: (tile: TileCoordinate) => void): void {
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      if (state.map.tiles[row * state.map.widthTiles + column]?.islandId === islandId) {
        visit({ column, row });
      }
    }
  }
}

type Finish = 'finishAtOnce' | 'leaveUnfinished';

/** Places the building; unless asked to leave it a site, finishes it and fills a cottage's beds. */
function placeAt(simulation: Simulation, kind: BuildingKind, tile: TileCoordinate, finish: Finish = 'finishAtOnce'): string | null {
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
function placeNear(
  simulation: Simulation,
  kind: BuildingKind,
  islandId: IslandId,
  near: TileCoordinate,
  finish: Finish = 'finishAtOnce',
): string | null {
  const { state, gameData } = simulation;
  let best: TileCoordinate | null = null;
  let bestDistance = Infinity;
  forEachTileOnIsland(state, islandId, (tile) => {
    const distance = Math.hypot(tile.column - near.column, tile.row - near.row);
    if (distance < bestDistance && findPlacementRefusal(state, gameData, kind, tile) === null) {
      best = tile;
      bestDistance = distance;
    }
  });
  return best === null ? null : placeAt(simulation, kind, best, finish);
}

function firstBuildingOfKind(state: GameState, kind: BuildingKind): Building {
  const building = Object.values(state.buildings).find((candidate) => candidate.kind === kind);
  if (building === undefined) {
    throw new Error(`The preview world has no ${kind}`);
  }
  return building;
}

function addStock(building: Building | undefined, amounts: ResourceAmounts): void {
  if (building !== undefined) {
    building.storage = { ...building.storage, ...amounts };
  }
}

function offsetTile(tile: TileCoordinate, columns: number, rows: number): TileCoordinate {
  return { column: tile.column + columns, row: tile.row + rows };
}
