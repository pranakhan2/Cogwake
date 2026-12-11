// Moving a worker through the legs of a journey: starting each leg, walking
// along it, waiting at the boarding station, and arriving.
//
// Riding is the train system's part. When the line's train stands at the
// boarding station it takes waiting workers aboard ('ridingTrain'); at the
// alighting station it sets them down on the station tile, advances
// journey.currentLegIndex past the ride leg and makes them 'walking' with
// distanceAlongLegTiles 0. From there this file carries on as usual.
//
// A journey whose destination has gone (the workplace was demolished, or the
// worker was let go meanwhile) ends at the end of the current leg: the worker
// turns idle and the commuting system sends them home.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { trainLineStopsAtBoth } from '../transport/transportQueries';
import type { JourneyPlanner } from './journeyPlanner';
import { pathLengthTiles, positionAlongPath } from './walkingPaths';
import type { Journey, JourneyLeg, Worker, WorkerActivity } from './workerState';

/** What every step of the commute needs to know about the tick being run. */
export interface CommuteContext {
  readonly state: GameState;
  readonly data: GameData;
  readonly planner: JourneyPlanner;
  readonly tickSeconds: number;
}

type WalkingActivity = Extract<WorkerActivity, { kind: 'walking' }>;
type WaitingActivity = Extract<WorkerActivity, { kind: 'waitingForTrain' }>;
type RideLeg = Extract<JourneyLeg, { kind: 'ride' }>;

/** Absorbs floating-point error when the distance walked exactly equals the leg's length. */
const arrivalTolerance = 1e-9;

export function startJourney(commute: CommuteContext, worker: Worker, journey: Journey): void {
  beginCurrentLeg(commute, worker, journey);
}

export function walkAlongLeg(commute: CommuteContext, worker: Worker, activity: WalkingActivity): void {
  const journey = activity.journey;
  const leg = currentLegOf(journey);
  // A leg that has not been started yet may have been handed back by a train, so check it like any leg start.
  const isStartingLegNoLongerWanted =
    activity.distanceAlongLegTiles === 0 && !isDestinationStillWanted(commute.state, worker, journey);
  if (leg?.kind !== 'walk' || isStartingLegNoLongerWanted) {
    // Handed back at a leg that is not a walk, past the last leg, or towards a destination gone meanwhile.
    beginCurrentLeg(commute, worker, journey);
    return;
  }
  activity.distanceAlongLegTiles += commute.data.workers.walkingSpeedTilesPerSecond * commute.tickSeconds;
  worker.position = positionAlongPath(leg.path, activity.distanceAlongLegTiles);
  if (activity.distanceAlongLegTiles + arrivalTolerance >= pathLengthTiles(leg.path)) {
    journey.currentLegIndex += 1;
    beginCurrentLeg(commute, worker, journey);
  }
}

/** Waiting workers stay put until the train takes them, unless their ride or destination has gone. */
export function waitForTrain(commute: CommuteContext, worker: Worker, activity: WaitingActivity): void {
  const leg = currentLegOf(activity.journey);
  const rideIsUseful =
    leg?.kind === 'ride' &&
    isDestinationStillWanted(commute.state, worker, activity.journey) &&
    isRideStillPossible(commute.state, leg);
  if (!rideIsUseful) {
    becomeIdle(worker);
  }
}

export function becomeIdle(worker: Worker): void {
  worker.activity = { kind: 'idle' };
}

function beginCurrentLeg(commute: CommuteContext, worker: Worker, journey: Journey): void {
  if (!isDestinationStillWanted(commute.state, worker, journey)) {
    becomeIdle(worker);
    return;
  }
  const leg = currentLegOf(journey);
  if (leg === undefined) {
    arrive(commute, worker, journey);
    return;
  }
  if (leg.kind === 'walk') {
    worker.activity = { kind: 'walking', journey, distanceAlongLegTiles: 0 };
    worker.position = positionAlongPath(leg.path, 0);
    return;
  }
  if (isRideStillPossible(commute.state, leg)) {
    worker.activity = { kind: 'waitingForTrain', journey };
  } else {
    becomeIdle(worker);
  }
}

function arrive(commute: CommuteContext, worker: Worker, journey: Journey): void {
  const destination = commute.state.buildings[journey.destinationBuildingId];
  if (destination === undefined) {
    becomeIdle(worker);
    return;
  }
  worker.position = { column: destination.tile.column, row: destination.tile.row };
  if (journey.purpose === 'toWork') {
    worker.activity = { kind: 'atWork', shiftSecondsRemaining: commute.data.workers.shiftLengthSeconds };
  } else {
    // A settler who has just arrived is fresh from the journey and ready to start work.
    const restSeconds = worker.isSettlingIn === true ? 0 : commute.data.workers.restLengthSeconds;
    delete worker.isSettlingIn;
    worker.activity = { kind: 'atHome', restSecondsRemaining: restSeconds };
  }
}

/** Home is always wanted; a workplace only while the worker still works there. */
function isDestinationStillWanted(state: GameState, worker: Worker, journey: Journey): boolean {
  if (state.buildings[journey.destinationBuildingId] === undefined) {
    return false;
  }
  return journey.purpose === 'toHome' || worker.workplaceId === journey.destinationBuildingId;
}

function isRideStillPossible(state: GameState, leg: RideLeg): boolean {
  const trainLine = state.trainLines[leg.trainLineId];
  return trainLine !== undefined && trainLineStopsAtBoth(trainLine, leg.boardingStationId, leg.alightingStationId);
}

function currentLegOf(journey: Journey): JourneyLeg | undefined {
  return journey.legs[journey.currentLegIndex];
}
