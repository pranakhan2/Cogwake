// The loop railway's tick (fixed, 10 a second): every train stands at its
// station, rests, or runs, and trains that are free are given work.
// Trains move one after another, those waiting longest for a junction
// first, then in id order; each holds the track it moves into before the
// next moves, so no two trains ever share a tile (trackHolding). A train
// finishing a call is given its next round there (dispatcher); a train with
// nothing to do looks for work every so often and meanwhile circulates or
// rests (idleTrains). Trains on their way are set down at the first gap
// (trainDeliveries), and the free first train is handed over here if it
// could not be when the first loop was finished.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { simulationConstants } from '../../game-data/simulationConstants';
import { planRound } from './dispatcher';
import { grantFirstTrainIfDue } from './firstTrainGrant';
import { busiestStation, mayRest } from './idleTrains';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { IssueLoopRailwayId, LoopRailway, LoopTrain, LoopTrainId } from './loopRailwayState';
import type { MovementContext } from './movementContext';
import { recordTickInTally } from './railwayTally';
import { routeTablesOf } from './routeTables';
import { holdingOf } from './trackHolding';
import { isJunction, type TrackNetwork } from './trackNetwork';
import { lastHeldIndex } from './trackReservation';
import { deliverTrainsOnTheWay } from './trainDeliveries';
import { runTrain } from './trainRunning';

export function advanceLoopRailway(railway: LoopRailway, settings: LoopRailwaySettings, tick: number, issueId: IssueLoopRailwayId): LoopRailwayEvent[] {
  const events = grantFirstTrainIfDue(railway, settings, issueId, tick);
  const holding = holdingOf(railway, settings);
  deliverTrainsOnTheWay(railway, settings, holding, events);
  const tables = routeTablesOf(railway, settings);
  const context: MovementContext = {
    railway,
    settings,
    tables,
    holding,
    firstInLineAt: firstInLineAtJunctions(tables.network, railway),
    tick,
    seconds: 1 / simulationConstants.ticksPerSecond,
    events,
  };
  const home = busiestStation(railway);
  const inTurn = Object.values(railway.trains).sort(longestWaitingFirst);
  for (const train of inTurn) {
    advanceTrain(context, train, home);
  }
  recordTickInTally(railway, settings, context.seconds);
  return events;
}

function advanceTrain(context: MovementContext, train: LoopTrain, home: string | null): void {
  const { seconds } = context;
  const activity = train.activity;
  if (activity.kind === 'atStation') {
    train.timeSpent.atStationSeconds += seconds;
    activity.secondsLeft -= seconds;
    if (activity.secondsLeft <= 0) {
      train.activity = { kind: 'running' };
      context.events.push({ kind: 'trainDeparted', trainId: train.id, stationId: activity.stationId });
      train.plan = planRound(context.railway, train, context.tables, context.tick, context.settings);
    }
    return;
  }
  if (train.plan.length === 0 && isTimeToLookForWork(context, train)) {
    train.plan = planRound(context.railway, train, context.tables, context.tick, context.settings);
  }
  const isIdle = train.plan.length === 0;
  if (activity.kind === 'resting') {
    if (isIdle && mayRest(context, train)) {
      train.timeSpent.restingSeconds += seconds;
      return;
    }
    train.activity = { kind: 'running' };
  }
  const nextCall = train.plan[0]?.stationId ?? null;
  const restsAtHome = isIdle && home !== null && mayRest(context, train);
  runTrain(context, train, { towardsStationId: nextCall ?? home, stopAtStationId: nextCall ?? (restsAtHome ? home : null) });
}

function longestWaitingFirst(first: LoopTrain, second: LoopTrain): number {
  return (first.waitingSinceTick ?? Number.POSITIVE_INFINITY) - (second.waitingSinceTick ?? Number.POSITIVE_INFINITY) || first.id.localeCompare(second.id);
}

/** For each junction a train is waiting at (the tile after the last it holds), the one waiting longest. */
function firstInLineAtJunctions(network: TrackNetwork, railway: LoopRailway): Map<number, LoopTrainId> {
  const firstInLine = new Map<number, LoopTrainId>();
  const waiting = Object.values(railway.trains).filter((train) => train.waitingSinceTick !== null).sort(longestWaitingFirst);
  for (const train of waiting) {
    const last = lastHeldIndex(network, train);
    const junction = last === undefined ? undefined : network.exits[last]?.[0];
    if (junction !== undefined && isJunction(network, junction) && !firstInLine.has(junction)) {
      firstInLine.set(junction, train.id);
    }
  }
  return firstInLine;
}

/** Free trains look for work every few ticks, spread out so they do not all look at once. */
function isTimeToLookForWork(context: MovementContext, train: LoopTrain): boolean {
  const every = context.settings.dispatch.idleRecheckTicks;
  const spread = [...train.id].reduce((total, character) => total + character.charCodeAt(0), 0);
  return (context.tick + spread) % every === 0;
}
