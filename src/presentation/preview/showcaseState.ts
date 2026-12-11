// Development only. A showcase GameState built directly as plain data on a
// generated world: one building of every kind, a train line over three
// stations, a sea route between the islands with its ship, and workers in
// every activity. It lets the whole world be seen without playing.

import type { BuildingKind, GameData } from '../../game-data';
import type { Building, GameState, Journey, TileCoordinate, Worker, WorkerActivity } from '../../simulation';
import { createNewGame, islandIdFor, tileAt, trainCarPlacements, shipPlacement } from '../../simulation';
import { findEdgePath, findSite, isFreeLand, isOcean, oceanBeside } from './showcaseSites';

export interface Showcase {
  readonly state: GameState;
  /** Paths the showcase's walking workers stroll back and forth along. */
  readonly walkingPaths: ReadonlyMap<string, readonly TileCoordinate[]>;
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
  const firstStation = place('station', home, depot.tile, 2);
  const secondStation = place('station', home, quarry.tile, 1);
  const thirdStation = place('station', home, lumberCamp.tile, 1);
  const homeHarbour = place('harbour', home, ironCentre);
  const ironHarbour = place('harbour', iron, homeCentre);
  place('ironMine', iron, ironCentre);
  place('station', iron, ironCentre, 2);

  addTrainLine(state, [firstStation, secondStation, thirdStation]);
  addSeaRoute(state, homeHarbour, ironHarbour);
  const walkingPaths = addWorkers(state, data, cottages, [lumberCamp, quarry, depot], firstStation);
  return { state, walkingPaths };
}

function addBuilding(state: GameState, data: GameData, kind: BuildingKind, tile: TileCoordinate): Building {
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

function addTrainLine(state: GameState, stations: readonly Building[]): void {
  const lineId = `trainLine-${state.nextEntityNumber++}`;
  const trackSegmentIds: string[] = [];
  for (let index = 1; index < stations.length; index += 1) {
    const from = stations[index - 1];
    const to = stations[index];
    const tiles = from && to ? findEdgePath(state, from.tile, to.tile, (tile) => isFreeLand(state, tile)) : null;
    if (from === undefined || to === undefined || tiles === null) {
      throw new Error('The showcase stations have no land route between them');
    }
    const segmentId = `trackSegment-${state.nextEntityNumber++}`;
    state.trackSegments[segmentId] = { id: segmentId, trainLineId: lineId, fromStationId: from.id, toStationId: to.id, tiles };
    trackSegmentIds.push(segmentId);
  }
  const start = stations[0]?.tile ?? { column: 0, row: 0 };
  state.trainLines[lineId] = {
    id: lineId,
    stopStationIds: stations.map((station) => station.id),
    trackSegmentIds,
    train: {
      distanceAlongRouteTiles: 0,
      travelDirection: 'towardsLastStop',
      stoppedAt: null,
      cargo: [],
      passengerWorkerIds: [],
      position: start,
      previousPosition: start,
    },
  };
  const line = state.trainLines[lineId];
  if (line !== undefined) {
    line.train.position = trainCarPlacements(state, line, 0, 0)[0]?.position ?? start;
  }
}

function addSeaRoute(state: GameState, origin: Building, destination: Building): void {
  const waterPath = findEdgePath(state, oceanBeside(state, origin.tile), oceanBeside(state, destination.tile), (tile) => isOcean(state, tile));
  if (waterPath === null) {
    throw new Error('The showcase harbours have no sea path between them');
  }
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

/** Four residents per cottage, spread over every activity a worker can have. */
function addWorkers(
  state: GameState,
  data: GameData,
  cottages: readonly Building[],
  workplaces: readonly Building[],
  station: Building,
): Map<string, TileCoordinate[]> {
  const walkingPaths = new Map<string, TileCoordinate[]>();
  const residentsPerCottage = data.buildings.cottage.housing?.residentCount ?? 4;
  const activityPlan = ['walking', 'atHome', 'waitingForTrain', 'walking', 'atWork', 'ridingTrain', 'idle', 'walking'] as const;
  let residentNumber = 0;
  for (const cottage of cottages) {
    for (let resident = 0; resident < residentsPerCottage; resident += 1) {
      const plan = activityPlan[residentNumber % activityPlan.length] ?? 'atHome';
      const workplace = workplaces[residentNumber % workplaces.length] ?? cottage;
      const path = findEdgePath(state, cottage.tile, workplace.tile, (tile) => tileAt(state.map, tile)?.terrain !== 'ocean') ?? [cottage.tile];
      const journey: Journey = { purpose: 'toWork', destinationBuildingId: workplace.id, legs: [{ kind: 'walk', path }], currentLegIndex: 0 };
      const activity: WorkerActivity = plan === 'walking'
        ? { kind: 'walking', journey, distanceAlongLegTiles: (residentNumber * 0.7) % Math.max(path.length - 1, 1) }
        : plan === 'atHome' ? { kind: 'atHome', restSecondsRemaining: 10 }
        : plan === 'atWork' ? { kind: 'atWork', shiftSecondsRemaining: 30 }
        : plan === 'idle' ? { kind: 'idle' }
        : { kind: plan, journey };
      const position = plan === 'waitingForTrain' ? station.tile : plan === 'idle' ? { column: cottage.tile.column + 0.4, row: cottage.tile.row + 0.5 } : cottage.tile;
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
