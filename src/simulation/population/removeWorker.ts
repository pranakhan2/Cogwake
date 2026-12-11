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
    for (const train of Object.values(railway.trains)) {
      train.passengerWorkerIds = train.passengerWorkerIds.filter((id) => id !== workerId);
    }
  }
  delete state.workers[workerId];
}
