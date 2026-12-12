// Running times over the one-way network for a reference train: from one
// tile to every other the way trains go, or from every tile to one. The
// dispatcher, passenger journeys and previews price routes with these; a
// train choosing its way at a diverge takes the exit with the least time
// still to run to where it is going.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { MinimumPriorityQueue } from '../world/minimumPriorityQueue';
import { referenceStepSeconds } from './loopTrainPhysics';
import type { TrackNetwork } from './trackNetwork';

/** Seconds from `start` to each tile (forwards) or from each tile to `start` (backwards); Infinity where there is no way. */
export function travelSeconds(network: TrackNetwork, start: number, direction: 'forwards' | 'backwards', settings: LoopRailwaySettings): Float64Array {
  const seconds = new Float64Array(network.tiles.length).fill(Number.POSITIVE_INFINITY);
  const settled = new Uint8Array(network.tiles.length);
  const queue = new MinimumPriorityQueue<number>();
  seconds[start] = 0;
  queue.add(start, 0);
  for (let current = queue.takeSmallest(); current !== undefined; current = queue.takeSmallest()) {
    if (settled[current] === 1) {
      continue;
    }
    settled[current] = 1;
    const links = direction === 'forwards' ? network.exits[current] : network.entries[current];
    for (const next of links ?? []) {
      const [from, to] = direction === 'forwards' ? [current, next] : [next, current];
      const total = (seconds[current] ?? 0) + stepSecondsBetween(network, from, to, settings);
      if (total < (seconds[next] ?? Number.POSITIVE_INFINITY)) {
        seconds[next] = total;
        queue.add(next, total);
      }
    }
  }
  return seconds;
}

export function stepSecondsBetween(network: TrackNetwork, from: number, to: number, settings: LoopRailwaySettings): number {
  const fromTile = network.tiles[from];
  const toTile = network.tiles[to];
  return fromTile === undefined || toTile === undefined ? 0 : referenceStepSeconds(fromTile, toTile, settings);
}
