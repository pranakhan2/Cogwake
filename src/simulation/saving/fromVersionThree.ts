// Converting a version 3 save (station buildings joined by free track into
// train lines; no heights, waterways, roads or carts) to the hand-drawn
// railway of version 4.
//
// - The land gains heights and waterways for the save's seed, if that
//   spoils no building (see landConversion); otherwise the save is too old.
// - Old track comes up and is refunded as if the player removed it: the
//   share trackRefundFraction of what that much track costs now. (Old track
//   was free, so this is a gift towards drawing it again.)
// - Each old station building is refunded in full (a station costs what the
//   old building did), with the goods it held; the island's storehouses take
//   what fits. Each old train is refunded as a locomotive, with its cargo.
// - Workers on the move (walking, waiting for or riding a train) stand idle
//   where they are, and those employed at a station lose the job.
// - New running totals start at zero. Milestones map onto the new chain:
//   a player still on one of the first three old goals starts the new chain
//   from the beginning; one who had reached the sea keeps the harbour and
//   everything after (see milestoneFor below).

import type { GameData, MilestoneId, ResourceAmounts } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { BuildingId, IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Worker } from '../population/workerState';
import { scaledDown } from '../railway/trainPurchase';
import { createEmptyCartFleet } from '../roads/cartState';
import { createEmptyRoadNetwork } from '../roads/roadState';
import { copyOfStatistics, emptyStatistics } from '../statistics';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { convertLand } from './landConversion';

/** Old milestones in old chain order; how many were completed decides where the new chain starts. */
const versionThreeChainLength = 6;
/** Completed old milestones that mean the player had reached the sea (setSail was current). */
const oldMilestonesBeforeTheSea = 3;
const newChainUpToTheSea: readonly MilestoneId[] = ['firstLine', 'ironHorse', 'roadInland', 'closeTheLoop', 'reachFarther', 'harbourBuilt'];
const newChainAfterTheSea: readonly MilestoneId[] = ['setSail', 'foothold', 'firstPour'];

/** The version 3 state, as far as conversion needs to know it. */
type VersionThreeState = GameState & { readonly trackSegments?: unknown; readonly trainLines?: unknown };

export function convertFromVersionThree(old: VersionThreeState, data: GameData): GameState | null {
  const stationIds = new Set(Object.values(old.buildings).filter((building) => (building.kind as string) === 'station').map((building) => building.id));
  const keptBuildings = Object.fromEntries(Object.entries(old.buildings).filter(([buildingId]) => !stationIds.has(buildingId)));
  const map = { ...old.map, tiles: old.map.tiles.map((tile) => (tile.buildingId !== null && stationIds.has(tile.buildingId) ? { ...tile, buildingId: null } : { ...tile })) };
  const land = convertLand(map, old.islands, keptBuildings, old.seed, data);
  if (land === null) {
    return null;
  }
  const { trackSegments, trainLines, ...rest } = old;
  const statistics = {
    ...emptyStatistics(),
    resourcesDeliveredToStorehouses: { ...(old.statistics.resourcesDeliveredToStorehouses ?? {}) },
    mealsEatenInCottages: old.statistics.mealsEatenInCottages ?? 0,
  };
  const state: GameState = {
    ...rest,
    map: land.map,
    heights: land.heights,
    waterways: land.waterways,
    buildings: keptBuildings,
    workers: Object.fromEntries(Object.entries(old.workers).map(([workerId, worker]) => [workerId, settledWorker(worker, stationIds)])),
    railways: {},
    roads: createEmptyRoadNetwork(),
    carts: createEmptyCartFleet(),
    works: {},
    statistics,
    progression: {
      completedMilestoneIds: milestonesFor(old.progression.completedMilestoneIds.length),
      currentMilestoneProgress: null,
      countsWhenMilestoneBegan: copyOfStatistics(statistics),
    },
  };
  refundStations(state, data, old.buildings, stationIds);
  refundTrack(state, data, trackSegments);
  refundTrains(state, data, trainLines, old.buildings);
  return state;
}

function milestonesFor(oldCompletedCount: number): MilestoneId[] {
  if (oldCompletedCount < oldMilestonesBeforeTheSea) {
    return [];
  }
  const afterTheSea = Math.min(oldCompletedCount, versionThreeChainLength) - oldMilestonesBeforeTheSea;
  return [...newChainUpToTheSea, ...newChainAfterTheSea.slice(0, afterTheSea)];
}

function settledWorker(worker: Worker, stationIds: ReadonlySet<BuildingId>): Worker {
  const workplaceId = worker.workplaceId !== null && stationIds.has(worker.workplaceId) ? null : worker.workplaceId;
  const kind = worker.activity.kind;
  if (kind !== 'walking' && kind !== 'waitingForTrain' && kind !== 'ridingTrain' && workplaceId === worker.workplaceId) {
    return worker;
  }
  const position = { column: Math.round(worker.position.column), row: Math.round(worker.position.row) };
  const { isSettlingIn: _settling, ...settled } = worker;
  return { ...settled, workplaceId, activity: { kind: 'idle' }, position, previousPosition: position };
}

function refundStations(state: GameState, data: GameData, oldBuildings: Readonly<Record<BuildingId, Building>>, stationIds: ReadonlySet<BuildingId>): void {
  for (const stationId of stationIds) {
    const station = oldBuildings[stationId];
    if (station !== undefined) {
      storeOnIsland(state, data, station.islandId, addAmounts(data.railway.stationCost, station.storage));
    }
  }
}

function refundTrack(state: GameState, data: GameData, trackSegments: unknown): void {
  const tilesByIsland = new Map<IslandId, number>();
  for (const segment of recordValues(trackSegments)) {
    for (const tile of arrayField(segment, 'tiles').filter(isTileCoordinate)) {
      const islandId = tileAt(state.map, tile)?.islandId ?? null;
      if (islandId !== null) {
        tilesByIsland.set(islandId, (tilesByIsland.get(islandId) ?? 0) + 1);
      }
    }
  }
  for (const [islandId, tiles] of tilesByIsland) {
    const cost: ResourceAmounts = {};
    for (const [resource, perTile] of Object.entries(data.railway.trackCostPerTile) as [keyof ResourceAmounts, number | undefined][]) {
      cost[resource] = (perTile ?? 0) * tiles;
    }
    storeOnIsland(state, data, islandId, scaledDown(cost, data.railway.trackRefundFraction));
  }
}

function refundTrains(state: GameState, data: GameData, trainLines: unknown, oldBuildings: Readonly<Record<BuildingId, Building>>): void {
  for (const line of recordValues(trainLines)) {
    const firstStopId = arrayField(line, 'stopStationIds').find((id): id is string => typeof id === 'string');
    const islandId = firstStopId === undefined ? undefined : oldBuildings[firstStopId]?.islandId;
    if (islandId === undefined) {
      continue;
    }
    const train = isRecord(line.train) ? line.train : {};
    const cargo = arrayField(train, 'cargo')
      .filter(isRecord)
      .reduce<ResourceAmounts>(
      (total, load) => (typeof load.resource === 'string' && typeof load.amount === 'number' ? addAmounts(total, { [load.resource]: load.amount }) : total),
      {},
    );
    storeOnIsland(state, data, islandId, addAmounts(cargo, scaledDown(data.railway.trains.locomotiveCost, data.railway.trainRefundFraction)));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordValues(value: unknown): Record<string, unknown>[] {
  return isRecord(value) ? Object.values(value).filter(isRecord) : [];
}

function arrayField(record: Record<string, unknown>, field: string): unknown[] {
  const value: unknown = record[field];
  return Array.isArray(value) ? value : [];
}

function isTileCoordinate(value: unknown): value is TileCoordinate {
  return isRecord(value) && typeof value.column === 'number' && typeof value.row === 'number';
}
