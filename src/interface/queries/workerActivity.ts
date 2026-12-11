// Puts what a worker is doing into words for the inspection panel.

import type { Worker } from '../../simulation';
import { workerActivityText } from '../text';

export function describeWorkerActivity(worker: Worker): string {
  const activity = worker.activity;
  switch (activity.kind) {
    case 'atHome':
      return worker.workplaceId === null ? workerActivityText.unemployedAtHome : workerActivityText.restingAtHome;
    case 'atWork':
      return workerActivityText.atWork;
    case 'walking':
      return activity.journey.purpose === 'toWork' ? workerActivityText.walkingToWork : workerActivityText.walkingHome;
    case 'waitingForTrain':
      return activity.journey.purpose === 'toWork'
        ? workerActivityText.waitingForTrainToWork
        : workerActivityText.waitingForTrainHome;
    case 'ridingTrain':
      return activity.journey.purpose === 'toWork'
        ? workerActivityText.ridingTrainToWork
        : workerActivityText.ridingTrainHome;
    case 'idle':
      return workerActivityText.idle;
  }
}
