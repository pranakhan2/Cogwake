// Trains with nothing to do must never block a one-way line. An idle train
// keeps circulating gently towards the busiest station (the one with most
// waiting), where it is soonest needed, and may rest there only while no
// other train is close behind it and no train anywhere is held up. The
// moment a train comes up behind, or any train is waiting, or work turns
// up, it moves on.

import { tileKey } from '../railway/tileSteps';
import type { LoopRailway, LoopStationId, LoopTrain } from './loopRailwayState';
import type { MovementContext } from './movementContext';
import { isHeldByAnother } from './trackHolding';

/** The station with most waiting (goods units and passengers), then most wanted; null without stations. */
export function busiestStation(railway: LoopRailway): LoopStationId | null {
  const scored = Object.values(railway.stations).map((station) => ({
    id: station.id,
    waiting: station.goods.reduce((total, lot) => total + lot.amount, 0) + station.passengers.reduce((total, group) => total + group.count, 0),
    wanted: Object.values(station.wants).reduce((total: number, amount) => total + (amount ?? 0), 0),
  }));
  scored.sort((first, second) => second.waiting - first.waiting || second.wanted - first.wanted || first.id.localeCompare(second.id));
  return scored[0]?.id ?? null;
}

/** True while an idle train may stand at its station: no train close behind it and none held up anywhere. */
export function mayRest(context: MovementContext, train: LoopTrain): boolean {
  const anyoneHeldUp = Object.values(context.railway.trains).some((other) => other.id !== train.id && other.holdReason !== null);
  return !anyoneHeldUp && !trainCloseBehind(context, train, context.settings.trains.idleRestClearBehindTiles);
}

/** Whether another train holds track within `withinTiles` behind this train's rear, along every way into it. */
function trainCloseBehind(context: MovementContext, train: LoopTrain, withinTiles: number): boolean {
  const network = context.tables.network;
  const rear = train.trail.tiles[train.trail.tiles.length - 1];
  const start = rear === undefined ? undefined : network.indexByKey.get(tileKey(rear));
  if (start === undefined) {
    return false;
  }
  const stepsBack = new Map([[start, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? start;
    const steps = stepsBack.get(current) ?? 0;
    if (steps >= withinTiles) {
      continue;
    }
    for (const previous of network.entries[current] ?? []) {
      const tile = network.tiles[previous]?.tile;
      if (tile !== undefined && isHeldByAnother(context.holding, tile, train.id)) {
        return true;
      }
      if (!stepsBack.has(previous)) {
        stepsBack.set(previous, steps + 1);
        queue.push(previous);
      }
    }
  }
  return false;
}
