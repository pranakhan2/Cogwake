// Workers moving into and out of cottages. A cottage's residents move in the
// moment it is built and leave (disappear) when it is demolished.

import type { Building } from '../economy/buildingState';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import { removeWorker } from './removeWorker';
import type { Worker } from './workerState';

export function moveResidentsIn(state: GameState, cottage: Building, residentCount: number): void {
  if (cottage.housing === null) {
    throw new Error(`Building ${cottage.id} is not a cottage`);
  }
  for (let resident = 0; resident < residentCount; resident += 1) {
    const worker = createUnemployedResident(state, cottage);
    state.workers[worker.id] = worker;
    cottage.housing.residentWorkerIds.push(worker.id);
  }
}

export function moveAllResidentsOut(state: GameState, cottage: Building): void {
  for (const workerId of cottage.housing?.residentWorkerIds ?? []) {
    removeWorker(state, workerId);
  }
}

function createUnemployedResident(state: GameState, cottage: Building): Worker {
  const homePosition = { column: cottage.tile.column, row: cottage.tile.row };
  return {
    id: issueEntityId(state, 'worker'),
    homeId: cottage.id,
    workplaceId: null,
    islandId: cottage.islandId,
    activity: { kind: 'atHome', restSecondsRemaining: 0 },
    position: homePosition,
    previousPosition: homePosition,
  };
}
