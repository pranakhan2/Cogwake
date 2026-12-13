// Removing a worker from the world, including every reference to them.

import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import { takeOffWorkplace } from './leaveJob';

export function removeWorker(state: GameState, workerId: WorkerId): void {
  const worker = state.workers[workerId];
  if (worker === undefined) {
    return;
  }
  const home = state.buildings[worker.homeId];
  if (home?.housing) {
    home.housing.residentWorkerIds = home.housing.residentWorkerIds.filter((id) => id !== workerId);
  }
  if (worker.workplaceId !== null) {
    takeOffWorkplace(state, worker.workplaceId, workerId);
  }
  for (const railway of Object.values(state.railways)) {
    for (const group of Object.values(railway.trains).flatMap((train) => train.passengers)) {
      if (group.workerIds.includes(workerId)) {
        group.workerIds = group.workerIds.filter((id) => id !== workerId);
        group.count -= 1;
      }
    }
  }
  delete state.workers[workerId];
}
