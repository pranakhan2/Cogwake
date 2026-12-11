// Commuting system: runs each worker's day. At home, rest for restLengthSeconds,
// then plan a Journey to work; at work, count down shiftLengthSeconds, then
// plan a Journey home. Moves walking workers along their leg at
// walkingSpeedTilesPerSecond and updates worker.position; when a walking leg
// ends at a boarding station, switches to 'waitingForTrain'. Boarding and
// alighting are done by the train system, which hands the worker back by
// advancing journey.currentLegIndex and setting 'walking'. Sends idle workers
// home, and idles workers whose journey destination no longer exists.
//
// Every trip is planned at departure, so changes to the railway take effect
// from the next trip. A worker who finds no route to work any more gives the
// job up and job assignment looks for another. Getting home always succeeds:
// with no ordinary route left, the worker walks the whole way.

import type { GameData } from '../../game-data';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { JourneyPlanner } from './journeyPlanner';
import { becomeIdle, type CommuteContext, startJourney, waitForTrain, walkAlongLeg } from './journeyProgress';
import { leaveJob } from './leaveJob';
import { tileUnder } from './walkingPaths';
import type { Worker, WorkerActivity } from './workerState';

type AtHomeActivity = Extract<WorkerActivity, { kind: 'atHome' }>;
type AtWorkActivity = Extract<WorkerActivity, { kind: 'atWork' }>;

/**
 * Absorbs floating-point error when counting a shift or rest down in tenths
 * of a second, so a 90-second shift lasts exactly 900 ticks, not 901.
 */
const timeRoundingTolerance = 1e-9;

export function advanceCommuting(state: GameState, data: GameData): void {
  const commute: CommuteContext = {
    state,
    data,
    planner: new JourneyPlanner(state, data),
    tickSeconds: secondsPerTick(data),
  };
  for (const worker of Object.values(state.workers)) {
    advanceWorkersDay(commute, worker);
  }
}

function advanceWorkersDay(commute: CommuteContext, worker: Worker): void {
  const activity = worker.activity;
  switch (activity.kind) {
    case 'atHome':
      restAtHome(commute, worker, activity);
      return;
    case 'atWork':
      workShift(commute, worker, activity);
      return;
    case 'walking':
      walkAlongLeg(commute, worker, activity);
      return;
    case 'waitingForTrain':
      waitForTrain(commute, worker, activity);
      return;
    case 'ridingTrain':
      // The train carries its passengers and sets them down; see journeyProgress.
      return;
    case 'idle':
      setOffHome(commute, worker);
      return;
  }
}

/** Unemployed workers stay at home with their rest long over. */
function restAtHome(commute: CommuteContext, worker: Worker, activity: AtHomeActivity): void {
  activity.restSecondsRemaining = countDown(activity.restSecondsRemaining, commute.tickSeconds);
  if (activity.restSecondsRemaining === 0 && worker.workplaceId !== null) {
    setOffToWork(commute, worker, worker.workplaceId);
  }
}

function workShift(commute: CommuteContext, worker: Worker, activity: AtWorkActivity): void {
  const stillEmployedHere = worker.workplaceId !== null && commute.state.buildings[worker.workplaceId] !== undefined;
  activity.shiftSecondsRemaining = countDown(activity.shiftSecondsRemaining, commute.tickSeconds);
  if (activity.shiftSecondsRemaining === 0 || !stillEmployedHere) {
    setOffHome(commute, worker);
  }
}

/** The seconds left after one more tick, never below zero. */
function countDown(secondsRemaining: number, tickSeconds: number): number {
  const remaining = secondsRemaining - tickSeconds;
  return remaining <= timeRoundingTolerance ? 0 : remaining;
}

function setOffToWork(commute: CommuteContext, worker: Worker, workplaceId: BuildingId): void {
  const workplace = commute.state.buildings[workplaceId];
  const trip =
    workplace === undefined
      ? null
      : commute.planner.plan(worker.islandId, tileUnder(worker.position), 'toWork', workplace);
  if (trip === null) {
    leaveJob(commute.state, worker);
    return;
  }
  startJourney(commute, worker, trip.journey);
}

function setOffHome(commute: CommuteContext, worker: Worker): void {
  const home = commute.state.buildings[worker.homeId];
  if (home === undefined) {
    // Cannot happen: demolishing a cottage removes its residents too.
    becomeIdle(worker);
    return;
  }
  const from = tileUnder(worker.position);
  const trip =
    commute.planner.plan(worker.islandId, from, 'toHome', home) ??
    commute.planner.planLongWalk(worker.islandId, from, 'toHome', home);
  if (trip === null) {
    // Standing somewhere no path leads home from (off the island's land): put them home directly.
    worker.position = { column: home.tile.column, row: home.tile.row };
    worker.activity = { kind: 'atHome', restSecondsRemaining: commute.data.workers.restLengthSeconds };
    return;
  }
  startJourney(commute, worker, trip.journey);
}
