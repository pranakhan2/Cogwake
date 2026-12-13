// Moving a worker through the legs of a journey: starting each leg, walking
// along it (by the time each tile is reached), waiting at the boarding
// station, and arriving.
//
// Riding is the trains' part (see trains/trainPassengers). A worker waiting
// at the boarding station is put on its platform, and the railway sends a
// train; it takes them aboard ('ridingTrain'), and at the alighting station
// sets them down on the platform, advances journey.currentLegIndex past the
// ride leg and makes them 'walking' with secondsAlongLeg 0. From there this
// file carries on as usual.
//
// A journey whose destination has gone (the workplace was demolished, the
// works finished, or the worker was let go meanwhile) ends at the end of the
// current leg: the worker turns idle and the commuting system sends them home.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { pointAtSeconds, totalSeconds } from '../roads/timedPath';
import { waitOnPlatform } from '../trains/trainPassengers';
import { canRideBetween } from '../trains/trainService';
import type { TileCoordinate, WorldPosition } from '../world/worldState';
import type { JourneyPlanner } from './journeyPlanner';
import { workplaceExists, workSiteOf } from './workplaces';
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

/** Absorbs floating-point error when the time walked exactly equals the leg's length. */
const arrivalTolerance = 1e-9;

export function startJourney(commute: CommuteContext, worker: Worker, journey: Journey): void {
  beginCurrentLeg(commute, worker, journey);
}

export function walkAlongLeg(commute: CommuteContext, worker: Worker, activity: WalkingActivity): void {
  const journey = activity.journey;
  const leg = currentLegOf(journey);
  // A leg that has not been started yet may have been handed back by a train, so check it like any leg start.
  const isStartingLegNoLongerWanted = activity.secondsAlongLeg === 0 && !isDestinationStillWanted(commute.state, worker, journey);
  if (leg?.kind !== 'walk' || isStartingLegNoLongerWanted) {
    // Handed back at a leg that is not a walk, past the last leg, or towards a destination gone meanwhile.
    beginCurrentLeg(commute, worker, journey);
    return;
  }
  activity.secondsAlongLeg += commute.tickSeconds;
  worker.position = pointAtSeconds(leg.path, activity.secondsAlongLeg).position;
  if (activity.secondsAlongLeg + arrivalTolerance >= totalSeconds(leg.path)) {
    const lastTile = leg.path.tiles[leg.path.tiles.length - 1];
    if (lastTile !== undefined) {
      // Exactly on the tile, so the next leg starts from it and stations see the worker there.
      worker.position = { column: lastTile.column, row: lastTile.row };
    }
    journey.currentLegIndex += 1;
    beginCurrentLeg(commute, worker, journey);
  }
}

/** Waiting workers stay put until a train takes them, unless their ride or destination has gone. */
export function waitForTrain(commute: CommuteContext, worker: Worker, activity: WaitingActivity): void {
  const leg = currentLegOf(activity.journey);
  const rideIsUseful = leg?.kind === 'ride' && isDestinationStillWanted(commute.state, worker, activity.journey) && isRideStillPossible(commute, leg);
  if (!rideIsUseful) {
    becomeIdle(worker);
  }
}

export function becomeIdle(worker: Worker): void {
  worker.activity = { kind: 'idle' };
}

/** The tile a worker stands on (or is crossing into), for planning a journey from where they are. */
export function tileUnder(position: WorldPosition): TileCoordinate {
  return { column: Math.round(position.column), row: Math.round(position.row) };
}

function beginCurrentLeg(commute: CommuteContext, worker: Worker, journey: Journey): void {
  if (!isDestinationStillWanted(commute.state, worker, journey)) {
    becomeIdle(worker);
    return;
  }
  const leg = currentLegOf(journey);
  if (leg === undefined) {
    arrive(commute.state, commute.data, worker, journey);
    return;
  }
  if (leg.kind === 'walk') {
    worker.activity = { kind: 'walking', journey, secondsAlongLeg: 0 };
    worker.position = pointAtSeconds(leg.path, 0).position;
    return;
  }
  if (isRideStillPossible(commute, leg)) {
    worker.activity = { kind: 'waitingForTrain', journey };
    waitOnPlatform(commute.state, worker, leg);
  } else {
    becomeIdle(worker);
  }
}

/** The worker arrives at the end of the journey: at work for a shift, or at home to rest. */
export function arrive(state: GameState, data: GameData, worker: Worker, journey: Journey): void {
  const destination = workSiteOf(state, journey.destinationId);
  if (destination === null || !isDestinationStillWanted(state, worker, journey)) {
    becomeIdle(worker);
    return;
  }
  if (state.buildings[journey.destinationId] !== undefined) {
    worker.position = { column: destination.tile.column, row: destination.tile.row };
  }
  if (journey.purpose === 'toWork') {
    worker.activity = { kind: 'atWork', shiftSecondsRemaining: data.workers.shiftLengthSeconds };
  } else {
    // A settler who has just arrived is fresh from the journey and ready to start work.
    const restSeconds = worker.isSettlingIn === true ? 0 : data.workers.restLengthSeconds;
    delete worker.isSettlingIn;
    worker.activity = { kind: 'atHome', restSecondsRemaining: restSeconds };
  }
}

/** Home is always wanted; a workplace or works only while the worker still works there. */
export function isDestinationStillWanted(state: GameState, worker: Worker, journey: Journey): boolean {
  if (!workplaceExists(state, journey.destinationId)) {
    return false;
  }
  return journey.purpose === 'toHome' || worker.workplaceId === journey.destinationId;
}

function isRideStillPossible(commute: CommuteContext, leg: RideLeg): boolean {
  return canRideBetween(commute.state.railways[leg.islandId], leg.boardingStationId, leg.alightingStationId, commute.data.railway);
}

function currentLegOf(journey: Journey): JourneyLeg | undefined {
  return journey.legs[journey.currentLegIndex];
}
