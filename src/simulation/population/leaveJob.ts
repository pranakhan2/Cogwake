// A worker giving up their job, for example because the train line they
// needed to get there was removed. They become unemployed and the job
// assignment system looks for other work for them.

import type { GameState } from '../GameState';
import type { Worker } from './workerState';

export function leaveJob(state: GameState, worker: Worker): void {
  if (worker.workplaceId === null) {
    return;
  }
  const workplace = state.buildings[worker.workplaceId];
  if (workplace !== undefined) {
    workplace.assignedWorkerIds = workplace.assignedWorkerIds.filter((workerId) => workerId !== worker.id);
  }
  worker.workplaceId = null;
}
