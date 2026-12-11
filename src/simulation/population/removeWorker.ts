// Removing a worker from the world, including every reference to them.

import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import { removeFromWorkforce } from './leaveJob';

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
    const workplace = state.buildings[worker.workplaceId];
    if (workplace) {
      removeFromWorkforce(workplace, workerId);
    }
  }
  for (const trainLine of Object.values(state.trainLines)) {
    trainLine.train.passengerWorkerIds = trainLine.train.passengerWorkerIds.filter((id) => id !== workerId);
  }
  delete state.workers[workerId];
}
