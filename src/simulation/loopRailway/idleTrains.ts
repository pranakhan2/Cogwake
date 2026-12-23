// Trains with nothing to do must never block a one-way line. An idle train
// keeps circulating gently towards one of the busiest stations, where it is
// soonest needed, and may rest there only while no other train is close behind it and no train anywhere is held up. The
// moment a train comes up behind, or any train is waiting, or work turns
// up, it moves on.

import { tileKey } from '../railway/tileSteps';
import type { LoopRailway, LoopStationId, LoopTrain, LoopTrainId } from './loopRailwayState';
import type { MovementContext } from './movementContext';
import { isHeldByAnother } from './trackHolding';

/**
 * Where each train with nothing to do heads for: the first to the busiest
 * station (most waiting, then most wanted), the next to the next busiest,
 * and round again. All of them making for one station would crowd the track
 * round it, and trains with work could not get in.
 */
export function idleDestinationsOf(railway: LoopRailway): ReadonlyMap<LoopTrainId, LoopStationId> {
  const scored = Object.values(railway.stations).map((station) => ({
    id: station.id,
    waiting: station.goods.reduce((total, lot) => total + lot.amount, 0) + station.passengers.reduce((total, group) => total + group.count, 0),
    wanted: Object.values(station.wants).reduce((total: number, amount) => total + (amount ?? 0), 0),
  }));
  scored.sort((first, second) => second.waiting - first.waiting || second.wanted - first.wanted || first.id.localeCompare(second.id));
  const idle = Object.values(railway.trains).filter((train) => train.plan.length === 0).sort((first, second) => first.id.localeCompare(second.id));
  const destinations = new Map<LoopTrainId, LoopStationId>();
  idle.forEach((train, index) => {
    const station = scored[index % scored.length];
    if (station !== undefined) {
      destinations.set(train.id, station.id);
    }
  });
  return destinations;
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
