// Workers moving into and out of cottages. A finished cottage starts empty;
// settlers move in one at a time (see settlementSystem) and leave
// (disappear) when it is demolished.

import type { Building } from '../economy/buildingState';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TileCoordinate } from '../world/worldState';
import { removeWorker } from './removeWorker';
import type { Worker } from './workerState';

/** Beds in the cottage nobody has taken yet; 0 for anything that is not a finished cottage. */
export function spareBedsIn(building: Building, residentCount: number): number {
  if (building.housing === null || building.construction !== null) {
    return 0;
  }
  return Math.max(0, residentCount - building.housing.residentWorkerIds.length);
}

/**
 * Puts residents straight into the cottage, at home and jobless. Settlers
 * normally walk in (see settlementSystem); this is for setting up worlds.
 */
export function moveResidentsIn(state: GameState, cottage: Building, residentCount: number): Worker[] {
  return Array.from({ length: residentCount }, () => takeInResident(state, cottage, cottage.tile));
}

/** A new resident of the cottage, standing at `arrivalTile`, jobless and at home in name. */
export function takeInResident(state: GameState, cottage: Building, arrivalTile: TileCoordinate): Worker {
  if (cottage.housing === null) {
    throw new Error(`Building ${cottage.id} is not a cottage`);
  }
  const position = { column: arrivalTile.column, row: arrivalTile.row };
  const worker: Worker = {
    id: issueEntityId(state, 'worker'),
    homeId: cottage.id,
    workplaceId: null,
    islandId: cottage.islandId,
    activity: { kind: 'atHome', restSecondsRemaining: 0 },
    position,
    previousPosition: position,
  };
  state.workers[worker.id] = worker;
  cottage.housing.residentWorkerIds.push(worker.id);
  return worker;
}

export function moveAllResidentsOut(state: GameState, cottage: Building): void {
  for (const workerId of cottage.housing?.residentWorkerIds ?? []) {
    removeWorker(state, workerId);
  }
}
