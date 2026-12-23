// Development only. A showcase GameState built directly as plain data on a
// generated world: one building of every kind, a sea route and an
// air route between the islands with their vessels, and workers in every activity. It lets the whole
// world be seen without playing. (Railways and roads have a scenario of
// their own, railwayScenario.ts.)

import type { BuildingKind, GameData } from '../../game-data';
import type { Building, GameState, Journey, TileCoordinate, TimedPath, Worker, WorkerActivity } from '../../simulation';
import { createNewGame, islandIdFor, tileAt, shipPlacement, straightAirPath } from '../../simulation';
import { findEdgePath, findSite, isOcean, oceanBeside } from './showcaseSites';

export interface Showcase {
  readonly state: GameState;
  /** Paths the showcase's walking workers stroll back and forth along. */
  readonly walkingPaths: ReadonlyMap<string, TimedPath>;
}

export function createShowcase(seed: number, data: GameData): Showcase {
  const state = createNewGame(seed, data);
  state.progression.completedMilestoneIds.push(...data.milestones.map((milestone) => milestone.id));
  const home = islandIdFor('home');
  const iron = islandIdFor('iron');
  const homeCentre = state.islands[home]?.centreTile ?? { column: 0, row: 0 };
  const ironCentre = state.islands[iron]?.centreTile ?? { column: 0, row: 0 };
  const depot = Object.values(state.buildings)[0];
  if (depot === undefined) {
    throw new Error('A new game always has its home depot');
  }
  const place = (kind: BuildingKind, island: string, near: TileCoordinate, minimumDistance = 0) =>
    addBuilding(state, data, kind, findSite(state, data, kind, island, near, minimumDistance));

  const cottages = [place('cottage', home, depot.tile, 1.5), place('cottage', home, depot.tile, 1.5), place('cottage', home, depot.tile, 2)];
  const lumberCamp = place('lumberCamp', home, depot.tile, 3);
  const quarry = place('quarry', home, depot.tile, 3);
  place('farm', home, depot.tile, 2);
  place('smelter', home, depot.tile, 3);
  place('steelworks', home, depot.tile, 3);
  place('brickworks', home, depot.tile, 3);
  place('townhouse', home, depot.tile, 2);
  place('townhouse', home, depot.tile, 2);
  const homeHarbour = place('harbour', home, ironCentre);
  place('fishery', home, homeHarbour.tile, 4);
  const ironHarbour = place('harbour', iron, homeCentre);
  place('ironMine', iron, ironCentre);
  const coal = islandIdFor('coal');
  const coalMine = place('coalMine', coal, state.islands[coal]?.centreTile ?? homeCentre);
  place('cottage', coal, coalMine.tile, 2);
  place('harbour', coal, homeHarbour.tile);
  const clay = islandIdFor('clay');
  const clayPit = place('clayPit', clay, state.islands[clay]?.centreTile ?? homeCentre);
  place('cottage', clay, clayPit.tile, 2);
  place('harbour', clay, homeHarbour.tile);
  const copper = islandIdFor('copper');
  const copperMine = place('copperMine', copper, state.islands[copper]?.centreTile ?? homeCentre);
  place('cottage', copper, copperMine.tile, 2);
  place('harbour', copper, homeHarbour.tile);
  place('brassworks', home, depot.tile, 5);
  place('clockTower', home, depot.tile, 2);
  const homeAirshipDock = place('airshipDock', home, homeHarbour.tile, 9);
  const sky = islandIdFor('sky');
  const crystalMine = place('crystalMine', sky, state.islands[sky]?.centreTile ?? homeCentre);
  place('cottage', sky, crystalMine.tile, 2);
  const skyAirshipDock = place('airshipDock', sky, crystalMine.tile, 3);

  addSeaRoute(state, homeHarbour, ironHarbour);
  addAirRoute(state, homeAirshipDock, skyAirshipDock);
  const walkingPaths = addWorkers(state, data, cottages, [lumberCamp, quarry, depot], depot);
  return { state, walkingPaths };
}

export function addBuilding(state: GameState, data: GameData, kind: BuildingKind, tile: TileCoordinate): Building {
  const mapTile = tileAt(state.map, tile);
  if (mapTile === null || mapTile.islandId === null) {
    throw new Error('Showcase buildings stand on land');
  }
  const definition = data.buildings[kind];
  const building: Building = {
    id: `building-${state.nextEntityNumber++}`,
    kind,
    tile,
    islandId: mapTile.islandId,
    storage: {},
    assignedWorkerIds: [],
    production: definition.production === null ? null : { progressSeconds: 0, inputsTakenForCurrentCycle: false, completedCycles: 3, stall: null },
    housing: definition.housing === null ? null : { residentWorkerIds: [], fedSecondsRemaining: 60, residentsAreFed: true },
    construction: null,
  };
  state.buildings[building.id] = building;
  mapTile.buildingId = building.id;
  return building;
}

function addSeaRoute(state: GameState, origin: Building, destination: Building): void {
  const waterPath = findEdgePath(state, oceanBeside(state, origin.tile), oceanBeside(state, destination.tile), (tile) => isOcean(state, tile));
  if (waterPath === null) {
    throw new Error('The showcase harbours have no sea path between them');
  }
  openRoute(state, origin, destination, waterPath);
}

function addAirRoute(state: GameState, origin: Building, destination: Building): void {
  openRoute(state, origin, destination, straightAirPath(origin.tile, destination.tile));
}

/** A route with its vessel well on its way and something in the hold. */
function openRoute(state: GameState, origin: Building, destination: Building, waterPath: readonly TileCoordinate[]): void {
  const start = waterPath[0] ?? origin.tile;
  const routeId = `seaRoute-${state.nextEntityNumber++}`;
  state.seaRoutes[routeId] = {
    id: routeId,
    originHarbourId: origin.id,
    destinationHarbourId: destination.id,
    waterPath,
    manifests: { outbound: ['food', 'wood'], return: ['ironOre'] },
    ship: {
      distanceAlongPathTiles: waterPath.length * 0.4,
      travelDirection: 'outbound',
      dockedAt: null,
      cargo: { food: 20, wood: 20 },
      position: start,
      previousPosition: start,
    },
  };
  const route = state.seaRoutes[routeId];
  if (route !== undefined) {
    route.ship.position = shipPlacement(route).position;
    route.ship.previousPosition = route.ship.position;
  }
}

/** How long the showcase's walkers take over each tile. */
const showcaseSecondsPerTile = 1.6;

/** Four residents per cottage, spread over every activity a worker can have. */
function addWorkers(
  state: GameState,
  data: GameData,
  cottages: readonly Building[],
  workplaces: readonly Building[],
  gatheringPlace: Building,
): Map<string, TimedPath> {
  const walkingPaths = new Map<string, TimedPath>();
  const residentsPerCottage = data.buildings.cottage.housing?.residentCount ?? 4;
  const activityPlan = ['walking', 'atHome', 'waitingForTrain', 'walking', 'atWork', 'ridingTrain', 'idle', 'walking'] as const;
  let residentNumber = 0;
  for (const cottage of cottages) {
    for (let resident = 0; resident < residentsPerCottage; resident += 1) {
      const plan = activityPlan[residentNumber % activityPlan.length] ?? 'atHome';
      const workplace = workplaces[residentNumber % workplaces.length] ?? cottage;
      const tiles = findEdgePath(state, cottage.tile, workplace.tile, (tile) => tileAt(state.map, tile)?.terrain !== 'ocean') ?? [cottage.tile];
      const path: TimedPath = { tiles, secondsAtTile: tiles.map((_tile, index) => index * showcaseSecondsPerTile) };
      const journey: Journey = { purpose: 'toWork', destinationId: workplace.id, legs: [{ kind: 'walk', path }], currentLegIndex: 0 };
      const activity: WorkerActivity = plan === 'walking'
        ? { kind: 'walking', journey, secondsAlongLeg: ((residentNumber * 0.7) % Math.max(tiles.length - 1, 1)) * showcaseSecondsPerTile }
        : plan === 'atHome' ? { kind: 'atHome', restSecondsRemaining: 10 }
        : plan === 'atWork' ? { kind: 'atWork', shiftSecondsRemaining: 30 }
        : plan === 'idle' ? { kind: 'idle' }
        : { kind: plan, journey };
      const position = plan === 'waitingForTrain' ? gatheringPlace.tile : plan === 'idle' ? { column: cottage.tile.column + 0.4, row: cottage.tile.row + 0.5 } : cottage.tile;
      const worker: Worker = {
        id: `worker-${state.nextEntityNumber++}`,
        homeId: cottage.id,
        workplaceId: workplace.id,
        islandId: cottage.islandId,
        activity,
        position,
        previousPosition: position,
      };
      state.workers[worker.id] = worker;
      cottage.housing?.residentWorkerIds.push(worker.id);
      workplace.assignedWorkerIds.push(worker.id);
      if (plan === 'walking') {
        walkingPaths.set(worker.id, path);
      }
      residentNumber += 1;
    }
  }
  return walkingPaths;
}
