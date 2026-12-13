// Development only: ready-made worlds that put the interface into each of
// its states for screenshots and the smoke test, opened with
// `?preview=fresh` or `?preview=established` (and `?preview=drawing` for the
// route-drawing check, see previewDrawingWorld.ts). They are built through the
// real simulation's commands (see previewWorldBuilding.ts). The established
// world keeps one construction site and one road still being built, with
// their crews at work, for the site and works inspectors. Never autosaved.

import { gameData, type GameData, type MilestoneId } from '../../game-data';
import { smallIslandsWorldGenerationSettings } from '../../game-data/smallIslandsWorldGeneration';
import { createNewGame, islandIdFor, layStretchCommandFor, planDrawnStretch, Simulation, suggestRoadFor, type IslandId, type TileCoordinate } from '../../simulation';
import { GameSession } from '../../session';
import { homeLoopPlanOf } from '../guidance/homeLoopPlan';
import { buildDrawingWorld } from './previewDrawingWorld';
import {
  addStock,
  advanceTicks,
  advanceUntilWorksAreBuilt,
  firstBuildingOfKind,
  offsetTile,
  placeFarFromEverything,
  placeNear,
} from './previewWorldBuilding';

export type PreviewWorldName = 'fresh' | 'established' | 'drawing';

/** A seed the simulation's own tests use, so the generated world is known to be sound. */
const previewSeed = 1234;
const ticksToSettleTheEstablishedWorld = 1500;
/** Plenty for the crews to build the whole loop and its stations. */
const mostTicksToBuildTheRailway = 20_000;
/** Long enough for builders to reach the deliberate unfinished works, short of finishing them. */
const ticksToStartTheUnfinishedWorks = 60;
const goalsMetInTheEstablishedWorld: readonly MilestoneId[] = ['firstLine', 'ironHorse', 'roadInland', 'reachFarther', 'harbourBuilt', 'setSail'];

export function isPreviewWorldName(name: string | null): name is PreviewWorldName {
  return name === 'fresh' || name === 'established' || name === 'drawing';
}

/**
 * The drawing check drags between fixed tiles of the preview seed's world as
 * it was on the small islands, so that world is still generated small.
 */
const drawingWorldData: GameData = { ...gameData, worldGeneration: smallIslandsWorldGenerationSettings };

export function createPreviewSession(name: PreviewWorldName): GameSession {
  const simulation = new Simulation(createNewGame(previewSeed, name === 'drawing' ? drawingWorldData : gameData));
  if (name === 'established') {
    buildEstablishedWorld(simulation);
  }
  if (name === 'drawing') {
    buildDrawingWorld(simulation);
  }
  return new GameSession(simulation, false);
}

/** Two islands: a home loop with stations and a train, cottages and producers, and a sea route to the iron island. */
function buildEstablishedWorld(simulation: Simulation): void {
  const state = simulation.state;
  const homeId = islandIdFor('home');
  state.progression.completedMilestoneIds = [...goalsMetInTheEstablishedWorld];
  const depot = firstBuildingOfKind(state, 'depot');
  addStock(depot, { wood: 400, stone: 300, food: 160 });

  const loopKeys = loopTileKeysWithRoomAround(simulation);
  const offTheLoop = (tile: TileCoordinate) => !loopKeys.has(`${tile.column},${tile.row}`);
  for (const kind of ['cottage', 'cottage', 'cottage', 'lumberCamp', 'farm', 'cottage', 'quarry', 'lumberCamp'] as const) {
    placeNear(simulation, kind, homeId, depot.tile, 'finishAtOnce', offTheLoop);
  }
  buildTheHomeLoop(simulation, homeId);
  openTheSeaRoute(simulation, homeId, depot.tile);
  const remoteFarm = addThingsAPlayerMightGetWrong(simulation, homeId);
  addStock(depot, { wood: 200, stone: 150 });

  advanceTicks(simulation, ticksToSettleTheEstablishedWorld);
  // Placed last and left unfinished, so the world shows works with their crews at work.
  placeNear(simulation, 'lumberCamp', homeId, offsetTile(depot.tile, -3, -3), 'leaveUnfinished', offTheLoop);
  const road = remoteFarm === null ? null : suggestRoadFor(state, simulation.gameData, remoteFarm);
  if (road !== null) {
    simulation.submit({ kind: 'layRoad', drawnTiles: road.routeTiles });
  }
  advanceTicks(simulation, ticksToStartTheUnfinishedWorks);
}

/** The loop the goal card would suggest, with a tile's room either side, so buildings leave it free. */
function loopTileKeysWithRoomAround(simulation: Simulation): Set<string> {
  const keys = new Set<string>();
  const plan = homeLoopPlanOf(simulation.state, simulation.gameData);
  for (const tile of plan?.tiles ?? []) {
    for (let rows = -1; rows <= 1; rows += 1) {
      for (let columns = -1; columns <= 1; columns += 1) {
        keys.add(`${tile.column + columns},${tile.row + rows}`);
      }
    }
  }
  return keys;
}

/** Lays the suggested loop, places its two stations, and buys a second train beside the free one. */
function buildTheHomeLoop(simulation: Simulation, homeId: IslandId): void {
  const plan = homeLoopPlanOf(simulation.state, simulation.gameData);
  if (plan === null) {
    return;
  }
  // Drawn round and back onto its first tile, so it wakes as the first loop once built.
  simulation.submit(layStretchCommandFor(planDrawnStretch(simulation.state, simulation.gameData, closedRound(plan.tiles))));
  advanceUntilWorksAreBuilt(simulation, mostTicksToBuildTheRailway);
  for (const tile of [plan.depotStationTile, plan.distantStationTile]) {
    simulation.submit({ kind: 'placeStation', tile });
  }
  advanceUntilWorksAreBuilt(simulation, mostTicksToBuildTheRailway);
  simulation.submit({ kind: 'buyTrain', islandId: homeId, wagons: ['goodsWagon', 'goodsWagon', 'passengerCarriage'], nearTile: plan.depotStationTile });
  placeNear(simulation, 'lumberCamp', homeId, plan.distantStationTile);
}

function openTheSeaRoute(simulation: Simulation, homeId: IslandId, depotTile: TileCoordinate): void {
  const state = simulation.state;
  const ironId = islandIdFor('iron');
  const homeHarbour = placeNear(simulation, 'harbour', homeId, depotTile);
  const ironCentre = state.islands[ironId]?.centreTile ?? depotTile;
  const ironHarbour = placeNear(simulation, 'harbour', ironId, ironCentre);
  if (homeHarbour === null || ironHarbour === null) {
    return;
  }
  const result = simulation.submit({ kind: 'createSeaRoute', originHarbourId: homeHarbour, destinationHarbourId: ironHarbour });
  if (result.succeeded && result.createdId !== null) {
    const routeId = result.createdId;
    simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: routeId, direction: 'outbound', resources: ['wood', 'food'] });
    simulation.submit({ kind: 'setSeaRouteManifest', seaRouteId: routeId, direction: 'return', resources: ['ironOre'] });
  }
  addStock(state.buildings[ironHarbour], { wood: 60, stone: 40 });
  placeNear(simulation, 'ironMine', ironId, ironCentre);
  placeNear(simulation, 'cottage', ironId, ironCentre);
}

/**
 * Situations the interface must explain: a cottage too far from any job or
 * food, and a farm whose goods no cart collects. Returns the farm's id.
 */
function addThingsAPlayerMightGetWrong(simulation: Simulation, homeId: IslandId): string | null {
  placeFarFromEverything(simulation, 'cottage', homeId);
  return placeFarFromEverything(simulation, 'farm', homeId);
}

/** A ring of tiles drawn round and back onto its first tile. */
function closedRound(ring: readonly TileCoordinate[]): TileCoordinate[] {
  const [first] = ring;
  return first === undefined ? [] : [...ring, first];
}
