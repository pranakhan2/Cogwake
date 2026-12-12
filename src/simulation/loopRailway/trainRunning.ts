// One tick of a running train. It claims track ahead (trackReservation),
// then moves into it: never beyond the track it holds less its following
// gap, never past the point where it stops for its next call (stopPoints),
// where it claims track only as far as the platform and may draw right up,
// at no more than the speed the slope allows, picking up speed gently and
// braking gently, harder only if it must to stop in time. Track it has left
// behind is let go at once. Reaching its stop it lets go of anything held
// beyond and calls at the station (or, with nothing to do, rests there if
// it may), so a standing train never holds a junction.

import type { LoopStationId, LoopTrain } from './loopRailwayState';
import { loopTrainLengthTiles, loopTrainWeightTonnes, stepSpeedTilesPerSecond } from './loopTrainPhysics';
import type { MovementContext } from './movementContext';
import { addToCount } from './railwayTally';
import { callAtStation } from './stationCalls';
import { stopDistanceFor } from './stopPoints';
import { markHeld, releaseHeld } from './trackHolding';
import { extendReservation, wantedAheadTiles, type ReservationOutcome } from './trackReservation';
import { positionTolerance, trimTrail } from '../railway/trainTrail';
import { tileKey } from '../railway/tileSteps';

export interface RunIntent {
  /** Where the train is heading: its next call, or for an idle train the busiest station. */
  readonly towardsStationId: LoopStationId | null;
  /** The station it will stop at when it gets there: its next call, or where an idle train may rest. */
  readonly stopAtStationId: LoopStationId | null;
}

export function runTrain(context: MovementContext, train: LoopTrain, intent: RunIntent): void {
  const { settings, seconds } = context;
  const knownStop = intent.stopAtStationId === null ? null : stopDistanceFor(context, train, intent.stopAtStationId);
  const wanted = wantedAheadTiles(train.speedTilesPerSecond, context);
  const outcome = extendReservation(context, train, intent.towardsStationId, knownStop === null ? wanted : Math.min(wanted, knownStop + 0.5));
  const stop = intent.stopAtStationId === null ? null : stopDistanceFor(context, train, intent.stopAtStationId);
  const heldAhead = 1 - train.trail.frontProgressTiles + train.reservedTiles.length + 0.5;
  // Drawing up at a platform held to its far side needs no gap: nothing lies beyond the stop.
  const reachesStop = stop !== null && stop <= heldAhead - 0.5 + positionTolerance;
  const limit = Math.max(0, reachesStop ? stop : Math.min(stop ?? Number.POSITIVE_INFINITY, heldAhead - settings.trains.followingGapTiles));
  train.speedTilesPerSecond = nextSpeed(context, train, limit);
  const distance = Math.min(train.speedTilesPerSecond * seconds, limit);
  moveFront(context, train, distance);
  releaseHeld(context.holding, train.id);
  markHeld(context.holding, train, settings);
  recordHold(context, train, outcome, distance);
  if (stop !== null && intent.stopAtStationId !== null && distance >= stop - positionTolerance) {
    arrive(context, train, intent.stopAtStationId);
  }
}

/** Speed for this tick: towards the slope's top speed at the gentle rates, and never too fast to stop within `limit`. */
function nextSpeed(context: MovementContext, train: LoopTrain, limit: number): number {
  const { settings, seconds, railway } = context;
  const ahead = railway.track[tileKey(train.trail.tiles[0] ?? { column: 0, row: 0 })];
  const behind = railway.track[tileKey(train.trail.tiles[1] ?? train.trail.tiles[0] ?? { column: 0, row: 0 })];
  const topSpeed = ahead === undefined || behind === undefined ? settings.trains.cruiseTilesPerSecond : stepSpeedTilesPerSecond(behind, ahead, loopTrainWeightTonnes(train, settings), settings);
  const current = train.speedTilesPerSecond;
  const eased = current < topSpeed ? Math.min(topSpeed, current + settings.trains.accelerationTilesPerSecondSquared * seconds) : Math.max(topSpeed, current - settings.trains.brakingTilesPerSecondSquared * seconds);
  return Math.min(eased, Math.sqrt(2 * settings.trains.brakingTilesPerSecondSquared * limit));
}

/** Moves the front along the track it holds, taking reserved tiles into its trail as it reaches them. */
function moveFront(context: MovementContext, train: LoopTrain, distance: number): void {
  const trail = train.trail;
  let remaining = distance;
  while (remaining > positionTolerance) {
    const toCentre = 1 - trail.frontProgressTiles;
    // Within rounding of the centre it stays on this tile: a train drawn up at a platform must not take in the tile beyond.
    if (remaining <= toCentre + positionTolerance) {
      trail.frontProgressTiles = Math.min(1, trail.frontProgressTiles + remaining);
      break;
    }
    const next = train.reservedTiles.shift();
    if (next === undefined) {
      trail.frontProgressTiles = 1;
      break;
    }
    remaining -= toCentre;
    trail.tiles.unshift(next);
    trail.frontProgressTiles = 0;
    addToCount(context.railway.tally.passagesByTileKey, tileKey(next), 1);
  }
  trimTrail(trail, loopTrainLengthTiles(train, context.settings));
  train.odometerTiles += distance;
}

function recordHold(context: MovementContext, train: LoopTrain, outcome: ReservationOutcome, distance: number): void {
  const { seconds, railway, tick } = context;
  const moved = distance > positionTolerance;
  train.waitingSinceTick = outcome.kind === 'waitingForJunction' ? (train.waitingSinceTick ?? tick) : null;
  train.holdReason = moved ? null : outcome.kind === 'waitingForJunction' ? 'waitingForJunction' : outcome.kind === 'blockedByTrain' ? 'trainAhead' : null;
  if (moved) {
    train.timeSpent.movingSeconds += seconds;
    recordSlowClimb(context, train);
  } else {
    train.timeSpent.waitingSeconds += seconds;
  }
  if (!moved && outcome.kind === 'waitingForJunction') {
    addToCount(railway.tally.queueSecondsByTileKeyThisMinute, tileKey(outcome.junction), seconds);
  }
}

function recordSlowClimb(context: MovementContext, train: LoopTrain): void {
  const { railway, settings, seconds } = context;
  const ahead = railway.track[tileKey(train.trail.tiles[0] ?? { column: 0, row: 0 })];
  const behind = railway.track[tileKey(train.trail.tiles[1] ?? { column: 0, row: 0 })];
  if (ahead !== undefined && behind !== undefined && ahead.railLevel > behind.railLevel && train.speedTilesPerSecond < settings.trains.cruiseTilesPerSecond) {
    addToCount(railway.tally.climbSecondsByTileKeyThisMinute, tileKey(ahead.tile), seconds);
  }
}

function arrive(context: MovementContext, train: LoopTrain, stationId: LoopStationId): void {
  train.speedTilesPerSecond = 0;
  train.reservedTiles = [];
  releaseHeld(context.holding, train.id);
  markHeld(context.holding, train, context.settings);
  const call = train.plan[0];
  if (call === undefined || call.stationId !== stationId) {
    train.activity = { kind: 'resting', stationId };
    return;
  }
  train.plan = train.plan.slice(1);
  const standSeconds = callAtStation(context.railway, train, call, context.tick, context.settings, context.events);
  train.activity = { kind: 'atStation', stationId, secondsLeft: standSeconds };
}
