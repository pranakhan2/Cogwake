// What happens to a workplace's workers when it is demolished: they become
// unemployed, and those on their way to it or working there stop where they
// are (idle) so the commuting system can send them home. Workers already on a
// train ride on; the commuting system idles them when they reach the station.

import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import type { Worker } from './workerState';

export function releaseWorkersFromWorkplace(state: GameState, workplace: Building): void {
  for (const workerId of workplace.assignedWorkerIds) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.workplaceId = null;
      if (isAtOrHeadingToWork(worker)) {
        worker.activity = { kind: 'idle' };
      }
    }
  }
  workplace.assignedWorkerIds = [];
}

function isAtOrHeadingToWork(worker: Worker): boolean {
  const activity = worker.activity;
  switch (activity.kind) {
    case 'atWork':
      return true;
    case 'walking':
    case 'waitingForTrain':
      return activity.journey.purpose === 'toWork';
    case 'ridingTrain':
    case 'atHome':
    case 'idle':
      return false;
  }
}
