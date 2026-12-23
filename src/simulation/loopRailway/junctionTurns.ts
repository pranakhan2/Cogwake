// Whose turn it is at each junction. Junctions serve trains in turn: the
// train waiting longest goes first. A train enters a junction only with its
// whole clearance run, which may pass further junctions, so its turn covers
// those too: otherwise trains circling through a junction just beyond could
// slip into its run for ever, one after another. Its turn stops short of
// any train already in the run, which must be free to move on out of it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { freeClearanceRun } from './clearanceRuns';
import type { LoopRailway, LoopStationId, LoopTrain, LoopTrainId } from './loopRailwayState';
import { exitsByPreference, type RouteTables } from './routeTables';
import { isHeldByAnother, lastHeldIndex, type TrackHolding } from './trackHolding';
import { isJunction } from './trackNetwork';
import { junctionClearanceTiles } from './trainCapacity';

/** By junction (network index): the train waiting longest whose way on passes it. */
export type JunctionTurns = ReadonlyMap<number, LoopTrain>;

export function longestWaitingFirst(first: LoopTrain, second: LoopTrain): number {
  return waitingSince(first) - waitingSince(second) || first.id.localeCompare(second.id);
}

const waitingSince = (train: LoopTrain) => train.waitingSinceTick ?? Number.MAX_SAFE_INTEGER;

/** Works out the turns; `idleDestinations` is where trains with nothing to do head for. */
export function junctionTurnsOf(railway: LoopRailway, tables: RouteTables, holding: TrackHolding, idleDestinations: ReadonlyMap<LoopTrainId, LoopStationId>, settings: LoopRailwaySettings): JunctionTurns {
  const { network } = tables;
  const turns = new Map<number, LoopTrain>();
  const waiting = Object.values(railway.trains).filter((train) => train.waitingSinceTick !== null).sort(longestWaitingFirst);
  for (const train of waiting) {
    const last = lastHeldIndex(network, train);
    const junction = last === undefined ? undefined : network.exits[last]?.[0];
    if (junction === undefined || !isJunction(network, junction)) {
      continue;
    }
    const towards = train.plan[0]?.stationId ?? idleDestinations.get(train.id) ?? null;
    const bestWay = (from: number) => exitsByPreference(tables, from, towards, settings).slice(0, 1);
    const run = freeClearanceRun(network, junction, junctionClearanceTiles(train.wagons.length, settings), bestWay, () => true) ?? [junction];
    for (const index of run) {
      if (isJunction(network, index) && !turns.has(index)) {
        turns.set(index, train);
      }
      const tile = network.tiles[index]?.tile;
      if (tile !== undefined && isHeldByAnother(holding, tile, train.id)) {
        break;
      }
    }
  }
  return turns;
}

/** True while the junction is being kept for another train, one that has waited longer than this one. */
export function isOthersTurn(turns: JunctionTurns, junction: number, train: LoopTrain): boolean {
  const first = turns.get(junction);
  return first !== undefined && first.id !== train.id && longestWaitingFirst(first, train) < 0;
}
