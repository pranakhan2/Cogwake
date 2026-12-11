// Puts what a worker is doing into words for the inspection panel. A
// builder's "work" is the construction site it is raising, and a settler
// walking home is a newcomer on the way to their new cottage.

import { isBuilder, type GameState, type Worker } from '../../simulation';
import { workerActivityText } from '../text';

export function describeWorkerActivity(state: GameState, worker: Worker): string {
  const activity = worker.activity;
  const builds = isBuilder(state, worker);
  switch (activity.kind) {
    case 'atHome':
      return worker.workplaceId === null ? workerActivityText.unemployedAtHome : workerActivityText.restingAtHome;
    case 'atWork':
      return builds ? workerActivityText.building : workerActivityText.atWork;
    case 'walking':
      if (activity.journey.purpose === 'toWork') {
        return builds ? workerActivityText.walkingToBuild : workerActivityText.walkingToWork;
      }
      return worker.isSettlingIn === true ? workerActivityText.arrivingAsSettler : workerActivityText.walkingHome;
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
