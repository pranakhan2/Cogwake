// A worker giving up their job or their place on a building crew, for
// example because the railway they needed to get there changed. They become
// unemployed and the job assignment system looks for other work for them.

import type { Building } from '../economy/buildingState';
import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Worker } from './workerState';

export function leaveJob(state: GameState, worker: Worker): void {
  if (worker.workplaceId === null) {
    return;
  }
  takeOffWorkplace(state, worker.workplaceId, worker.id);
  worker.workplaceId = null;
}

/** Takes the worker off the list of the building's workers or builders, or off the works' crew. */
export function takeOffWorkplace(state: GameState, workplaceId: string, workerId: WorkerId): void {
  const building = state.buildings[workplaceId];
  if (building !== undefined) {
    removeFromWorkforce(building, workerId);
  }
  const works = state.works[workplaceId];
  if (works !== undefined) {
    works.builderWorkerIds = works.builderWorkerIds.filter((id) => id !== workerId);
  }
}

/** Takes the worker off the building's list of workers, and off its building crew if it is a site. */
export function removeFromWorkforce(workplace: Building, workerId: WorkerId): void {
  workplace.assignedWorkerIds = workplace.assignedWorkerIds.filter((id) => id !== workerId);
  if (workplace.construction !== null) {
    workplace.construction.builderWorkerIds = workplace.construction.builderWorkerIds.filter((id) => id !== workerId);
  }
}
