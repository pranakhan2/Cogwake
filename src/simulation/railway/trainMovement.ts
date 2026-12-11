// The railway's tick: every train stands at its station or moves, and on an
// open line the convoy turns round once it has gathered (docs/GAME_DESIGN.md section 8,
// "Trains").
//
// Trains move one after another. Each moves only into track that no other
// train touches at that moment (see trainLookAhead) and marks what it now
// touches before the next train moves, so no two trains ever share a tile.
// - At a station a train stands for stationDwellSeconds. The tick it is due
//   to leave it reports 'trainDeparting' and moves off the next tick.
// - At the end of a branch a train turns round and heads back.
// - On an open line, when no train on the main line could move this tick and
//   none is standing at a station, the convoy has gathered: every train there
//   turns round and the way trains run is reversed.
// - Speed over each step follows the slope, bridges and the train's weight
//   (trainPhysics); a step is crossed in the time it takes, so a train's run
//   matches the lap times the queries report.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { recordTickInTally } from './cargoInterface';
import { mainLineHolds, wagonCountsOf } from './railwayCapacity';
import type { RailwayEvent } from './railwayEvents';
import { describeLayout, type RailwayLayout } from './railwayLayout';
import type { Railway, Train } from './railwayState';
import { nextTileFrom } from './routeChoice';
import { type LookAheadContext, type MovePlan, planMove } from './trainLookAhead';
import { stepSpeedTilesPerSecond, trainLengthTiles, trainWeightTonnes } from './trainPhysics';
import { markTrain, occupancyOf, unmarkTrain } from './trainPlacement';
import { positionTolerance, touchedTiles, trimTrail } from './trainTrail';
import { copyTile, sameTile, tileKey } from './tileSteps';
import { isFrontOnMainLine, turnMainLineTrainsRound, turnTrainRound } from './turningRound';

interface TickContext extends LookAheadContext {
  readonly railway: Railway;
  readonly seconds: number;
  readonly events: RailwayEvent[];
}

/** Advances every train on the railway by `seconds` (one simulation tick) and reports what happened. */
export function advanceRailway(railway: Railway, settings: RailwaySettings, seconds: number): RailwayEvent[] {
  const layout = describeLayout(railway);
  const context: TickContext = {
    railway,
    layout,
    settings,
    occupancy: occupancyOf(railway, settings),
    branchesInService: mainLineHolds(railway, wagonCountsOf(railway), settings),
    seconds,
    events: [],
  };
  const heldTrainIds = new Set<string>();
  for (const train of Object.values(railway.trains)) {
    if (advanceTrain(context, train) === 'heldUp') {
      heldTrainIds.add(train.id);
    }
  }
  turnConvoyRoundIfGathered(context, heldTrainIds);
  recordTickInTally(railway, settings, seconds);
  return context.events;
}

/** Moves or stands one train for the tick; 'heldUp' if it wanted to move but could not. */
function advanceTrain(context: TickContext, train: Train): 'moved' | 'stood' | 'heldUp' {
  if (train.activity.kind === 'atStation') {
    standAtStation(context, train);
    return 'stood';
  }
  turnRoundAtBranchEnd(context, train);
  const lookAheadTiles = Math.ceil(context.settings.trains.flatSpeedTilesPerSecond * context.seconds + context.settings.trains.minimumGapTiles) + 2;
  const plan = planMove(context, train, lookAheadTiles);
  const distance = distanceInTime(context, train, plan);
  moveFront(context, train, plan, distance);
  const arrived = plan.limitReason === 'station' && distance >= plan.limitTiles - positionTolerance;
  if (arrived) {
    arriveAtStation(context, train, plan);
  }
  recordTimeSpent(context, train, plan, distance);
  return distance > positionTolerance ? 'moved' : 'heldUp';
}

function standAtStation(context: TickContext, train: Train): void {
  const activity = train.activity;
  if (activity.kind !== 'atStation') {
    return;
  }
  train.timeSpent.atStationSeconds += context.seconds;
  train.holdReason = null;
  activity.secondsUntilDeparture -= context.seconds;
  if (activity.secondsUntilDeparture <= positionTolerance) {
    context.events.push({ kind: 'trainDeparting', trainId: train.id, stationId: activity.stationId });
    train.activity = { kind: 'running' };
  }
}

function turnRoundAtBranchEnd(context: TickContext, train: Train): void {
  const front = train.trail.tiles[0];
  const behind = train.trail.tiles[1];
  const place = front === undefined ? undefined : context.layout.placeByKey.get(tileKey(front));
  if (front === undefined || place?.line !== 'branch' || train.trail.frontProgressTiles < 1 - positionTolerance) {
    return;
  }
  const atBufferStop = nextTileFrom(context.layout, front, behind ?? null, context.railway.mainLineDirection, () => false) === null;
  if (atBufferStop) {
    turnTrainRound(train, context.settings);
    train.branchTrip = { branchId: place.branchId, phase: 'returning' };
  }
}

/** How far the front gets in the tick's time, step by step at each step's speed, up to the plan's limit. */
function distanceInTime(context: TickContext, train: Train, plan: MovePlan): number {
  const weight = trainWeightTonnes(train, context.settings);
  const progress = train.trail.frontProgressTiles;
  let travelled = 0;
  let secondsLeft = context.seconds;
  for (let index = 0; index < plan.routeTiles.length; index += 1) {
    const stepLength = index === 0 ? 1 - progress : 1;
    const from = index === 0 ? train.trail.tiles[1] : plan.routeTiles[index - 1];
    const to = plan.routeTiles[index];
    const fromTrack = from === undefined ? undefined : context.layout.trackTileByKey.get(tileKey(from));
    const toTrack = to === undefined ? undefined : context.layout.trackTileByKey.get(tileKey(to));
    if (stepLength <= 0 || fromTrack === undefined || toTrack === undefined) {
      continue;
    }
    const speed = stepSpeedTilesPerSecond(fromTrack, toTrack, weight, context.settings.trains);
    const covered = Math.min(stepLength, plan.limitTiles - travelled, secondsLeft * speed);
    travelled += Math.max(0, covered);
    secondsLeft -= Math.max(0, covered) / speed;
    if (travelled >= plan.limitTiles - 1e-12 || secondsLeft <= 1e-12) {
      break;
    }
  }
  return travelled;
}

function moveFront(context: TickContext, train: Train, plan: MovePlan, distance: number): void {
  if (distance <= 0) {
    return;
  }
  const trail = train.trail;
  let progress = trail.frontProgressTiles + distance;
  for (let index = 1; progress > 1 + positionTolerance && plan.routeTiles[index] !== undefined; index += 1) {
    const enteredFrom = plan.routeTiles[index - 1];
    const entered = plan.routeTiles[index];
    if (entered === undefined || enteredFrom === undefined) {
      break;
    }
    startBranchTripIfTurningUp(context.layout, train, enteredFrom, entered);
    trail.tiles.unshift(copyTile(entered));
    progress -= 1;
  }
  trail.frontProgressTiles = Math.abs(progress - 1) < positionTolerance ? 1 : Math.min(progress, 1);
  train.odometerTiles += distance;
  const lengthTiles = trainLengthTiles(train.wagons.length, context.settings.trains);
  trimTrail(trail, lengthTiles);
  unmarkTrain(context.occupancy, train.id);
  markTrain(context.occupancy, train.id, trail, lengthTiles);
  endBranchTripOnceOff(context.layout, train, lengthTiles);
}

function startBranchTripIfTurningUp(layout: RailwayLayout, train: Train, from: TileCoordinate, to: TileCoordinate): void {
  const branch = layout.branchByJunctionKey.get(tileKey(from));
  if (branch !== undefined && sameTile(branch.tiles[0]?.tile, to)) {
    train.branchTrip = { branchId: branch.id, phase: 'outbound' };
  }
}

function endBranchTripOnceOff(layout: RailwayLayout, train: Train, lengthTiles: number): void {
  if (train.branchTrip?.phase !== 'returning') {
    return;
  }
  const stillOnBranch = touchedTiles(train.trail, lengthTiles).some((tile) => layout.placeByKey.get(tileKey(tile))?.line === 'branch');
  if (!stillOnBranch) {
    train.branchTrip = null;
  }
}

function arriveAtStation(context: TickContext, train: Train, plan: MovePlan): void {
  const station = context.layout.stationByKey.get(tileKey(train.trail.tiles[0] ?? { column: -1, row: -1 }));
  if (station === undefined || plan.limitReason !== 'station') {
    return;
  }
  train.trail.frontProgressTiles = 1;
  train.activity = { kind: 'atStation', stationId: station.id, secondsUntilDeparture: context.settings.trains.stationDwellSeconds };
  context.events.push({ kind: 'trainArrived', trainId: train.id, stationId: station.id });
}

function recordTimeSpent(context: TickContext, train: Train, plan: MovePlan, distance: number): void {
  const moved = distance > positionTolerance;
  const reason = plan.limitReason;
  const isHold = reason === 'trainAhead' || reason === 'joiningMainLine' || reason === 'givingWayAtJunction' || reason === 'endOfLine';
  train.holdReason = !moved && isHold ? reason : null;
  const spent = train.timeSpent;
  if (moved || train.holdReason === null) {
    spent.movingSeconds += context.seconds;
  } else if (train.holdReason === 'trainAhead') {
    spent.behindTrainSeconds += context.seconds;
  } else if (train.holdReason === 'endOfLine') {
    spent.atEndOfLineSeconds += context.seconds;
  } else {
    spent.atJunctionSeconds += context.seconds;
  }
}

function turnConvoyRoundIfGathered(context: TickContext, heldTrainIds: ReadonlySet<string>): void {
  const railway = context.railway;
  if (railway.mainLine.isLoop) {
    return;
  }
  const convoy = Object.values(railway.trains).filter((train) => isFrontOnMainLine(context.layout, train));
  const hasGathered =
    convoy.length > 0 &&
    convoy.every((train) => heldTrainIds.has(train.id));
  if (hasGathered) {
    turnMainLineTrainsRound(railway, context.layout, context.settings);
  }
}
