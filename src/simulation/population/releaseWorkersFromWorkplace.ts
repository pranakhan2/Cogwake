// Letting workers go from a workplace, when it is demolished or, for the
// builders of a finished site, when there is no post for them: they become
// unemployed, and those on their way to it or working there stop where they
// are (idle) so the commuting system can send them home. Workers already on a
// train ride on; the commuting system idles them when they reach the station.
// Works let their crew go the same way (see buildingCrews).

import type { Building } from '../economy/buildingState';
import type { WorkerId } from '../entityIds';
import type { GameState } from '../GameState';
import type { Worker } from './workerState';

/** Lets go everyone who works at or builds the workplace. */
export function releaseWorkersFromWorkplace(state: GameState, workplace: Building): void {
  const workerIds: WorkerId[] = [...workplace.assignedWorkerIds, ...(workplace.construction?.builderWorkerIds ?? [])];
  releaseWorkers(
    state,
    workerIds.map((workerId) => state.workers[workerId]).filter((worker): worker is Worker => worker !== undefined),
  );
  workplace.assignedWorkerIds = [];
  if (workplace.construction !== null) {
    workplace.construction.builderWorkerIds = [];
  }
}

export function releaseWorkers(state: GameState, workers: readonly Worker[]): void {
  for (const worker of workers) {
    if (state.workers[worker.id] === undefined) {
      continue;
    }
    worker.workplaceId = null;
    if (isAtOrHeadingToWork(worker)) {
      worker.activity = { kind: 'idle' };
    }
  }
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
