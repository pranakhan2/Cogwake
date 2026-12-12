// The dispatcher: trains route themselves by supply and demand, with no
// orders from the player. Whenever a train is free, or finishes a call, it
// is given a round: the stations to call at, in order, and what to pick up
// and set down at each.
// - What it carries is set down first: its round starts with those stations,
//   nearest first along the way.
// - Then the open jobs (openJobs) are taken most urgent first: urgency grows
//   with every second goods or passengers have waited and falls with the
//   time the train would take to reach them. The first job a free train
//   takes may lie anywhere; any other joins the round only if it adds little
//   running time, so pickups along the way are combined.
// - Each job is fitted where it adds least time, never filling the wagons or
//   carriages past their capacity at any point of the round; a load too big
//   for the room left is split, the rest left for another train.
// A job in a round is a promise: no other train chases it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { tileKey } from '../railway/tileSteps';
import type { CallLoad, LoopRailway, LoopStationId, LoopTrain, TrainCall } from './loopRailwayState';
import { loopTrainCapacity } from './loopTrainPhysics';
import { openJobs, type OpenJob } from './openJobs';
import { secondsFromTileToStation, type RouteTables } from './routeTables';
import { roundSeconds, spareRoomBetween } from './roundCosts';

export function planRound(railway: LoopRailway, train: LoopTrain, tables: RouteTables, tick: number, settings: LoopRailwaySettings): TrainCall[] {
  const position = planningPosition(train, tables);
  if (position === null) {
    return [];
  }
  let calls = setDownCalls(train, tables, position);
  const capacity = loopTrainCapacity(train, settings);
  const jobs = openJobs(railway, tables, tick)
    .map((job) => ({ job, urgency: urgencyOf(job, tables, position, settings) }))
    .filter((entry) => Number.isFinite(entry.urgency))
    .sort((first, second) => second.urgency - first.urgency || jobOrder(first.job).localeCompare(jobOrder(second.job)));
  let takesWork = false;
  for (const { job } of jobs) {
    if (calls.length >= settings.dispatch.mostCallsPerRound) {
      break;
    }
    const isFirstWork = !takesWork && calls.length === 0;
    const allowance = isFirstWork ? Number.POSITIVE_INFINITY : settings.dispatch.combineDetourAllowanceSeconds;
    const fitted = bestFit(calls, job, train, capacity, tables, position, allowance, settings);
    if (fitted !== null) {
      calls = fitted.calls;
      takesWork = true;
    }
  }
  return calls;
}

/** Where the train's round is priced from: the end of the track it holds ahead, since it is committed that far. */
export function planningPosition(train: LoopTrain, tables: RouteTables): number | null {
  const tile = train.reservedTiles[train.reservedTiles.length - 1] ?? train.trail.tiles[0];
  return tile === undefined ? null : (tables.network.indexByKey.get(tileKey(tile)) ?? null);
}

function urgencyOf(job: OpenJob, tables: RouteTables, position: number, settings: LoopRailwaySettings): number {
  const away = secondsFromTileToStation(tables, position, job.fromStationId);
  return job.waitingSeconds * settings.dispatch.urgencyPerSecondWaiting - away * settings.dispatch.urgencyLostPerSecondAway;
}

function jobOrder(job: OpenJob): string {
  return `${job.fromStationId}|${job.lotKey}|${job.toStationId}`;
}

/** Calls to set down what the train carries, nearest first along the way; loads whose station is gone come off at the nearest station. */
function setDownCalls(train: LoopTrain, tables: RouteTables, position: number): TrainCall[] {
  const loadsByStation = new Map<LoopStationId | null, CallLoad[]>();
  const add = (stationId: LoopStationId | null, load: CallLoad) => loadsByStation.set(stationId, [...(loadsByStation.get(stationId) ?? []), load]);
  train.goods.forEach((load) => add(load.toStationId, { kind: 'goods', resource: load.resource, amount: load.amount, toStationId: load.toStationId ?? '', lotKey: '' }));
  train.passengers.forEach((group) => add(group.toStationId, { kind: 'passengers', resource: null, amount: group.count, toStationId: group.toStationId ?? '', lotKey: '' }));
  const calls: TrainCall[] = [];
  let from = position;
  const left = new Set([...loadsByStation.keys()].filter((stationId): stationId is LoopStationId => stationId !== null));
  while (left.size > 0) {
    const nearest = [...left].sort((first, second) => secondsFromTileToStation(tables, from, first) - secondsFromTileToStation(tables, from, second) || first.localeCompare(second))[0];
    if (nearest === undefined) {
      break;
    }
    left.delete(nearest);
    calls.push({ stationId: nearest, pickUps: [], setDowns: loadsByStation.get(nearest) ?? [] });
    from = tables.stationIndex.get(nearest) ?? from;
  }
  const orphans = loadsByStation.get(null) ?? [];
  const firstCall = calls[0];
  if (orphans.length > 0) {
    const nearestStation = [...tables.stationIndex.keys()].sort((first, second) => secondsFromTileToStation(tables, position, first) - secondsFromTileToStation(tables, position, second))[0];
    if (firstCall !== undefined) {
      calls[0] = { ...firstCall, setDowns: [...firstCall.setDowns, ...orphans] };
    } else if (nearestStation !== undefined) {
      calls.push({ stationId: nearestStation, pickUps: [], setDowns: orphans });
    }
  }
  return calls;
}

interface Fitted {
  readonly calls: TrainCall[];
  readonly addedSeconds: number;
  readonly amount: number;
}

/**
 * The job fitted into the round, adding at most `allowanceSeconds`: as much
 * of it as there is room for, where it adds least time. Null if none fits.
 */
function bestFit(
  calls: readonly TrainCall[],
  job: OpenJob,
  train: LoopTrain,
  capacity: { goodsUnits: number; seats: number },
  tables: RouteTables,
  position: number,
  allowanceSeconds: number,
  settings: LoopRailwaySettings,
): Fitted | null {
  const before = roundSeconds(calls, tables, position, settings);
  const room = job.kind === 'goods' ? capacity.goodsUnits : capacity.seats;
  let best: Fitted | null = null;
  for (let pickupAt = 0; pickupAt <= calls.length; pickupAt += 1) {
    for (let setDownAt = pickupAt; setDownAt <= calls.length; setDownAt += 1) {
      const spare = spareRoomBetween(calls, train, job.kind, room, pickupAt, setDownAt);
      const amount = Math.min(job.amount, spare);
      if (amount <= 0) {
        continue;
      }
      const load: CallLoad = { kind: job.kind, resource: job.resource, amount, toStationId: job.toStationId, lotKey: job.lotKey };
      const candidate = mergeNeighbours([
        ...calls.slice(0, pickupAt),
        { stationId: job.fromStationId, pickUps: [load], setDowns: [] },
        ...calls.slice(pickupAt, setDownAt),
        { stationId: job.toStationId, pickUps: [], setDowns: [load] },
        ...calls.slice(setDownAt),
      ]);
      const addedSeconds = roundSeconds(candidate, tables, position, settings) - before;
      if (addedSeconds > allowanceSeconds) {
        continue;
      }
      // Carrying more of the job beats a shorter round: the rest would need another trip.
      if (best === null || amount > best.amount || (amount === best.amount && addedSeconds < best.addedSeconds)) {
        best = { calls: candidate, addedSeconds, amount };
      }
    }
  }
  return best;
}

/** Calls at the same station one after another become one call. */
function mergeNeighbours(calls: readonly TrainCall[]): TrainCall[] {
  const merged: TrainCall[] = [];
  for (const call of calls) {
    const last = merged[merged.length - 1];
    if (last !== undefined && last.stationId === call.stationId) {
      merged[merged.length - 1] = { stationId: call.stationId, pickUps: [...last.pickUps, ...call.pickUps], setDowns: [...last.setDowns, ...call.setDowns] };
    } else {
      merged.push(call);
    }
  }
  return merged;
}
