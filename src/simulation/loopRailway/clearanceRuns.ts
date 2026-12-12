// A train never enters a junction unless it can clear it: before it holds a
// junction tile it must hold the run of track beyond, long enough for its
// tail to clear the junction. If another junction lies in that run, the run
// goes on until the tail clears that one too. So no train ever stands
// across a junction, where it would block the other line through it.
// The longest such run any train could need, over every way it might go, is
// part of the most track a standing train can want (trainCapacity).

import { isJunction, type TrackNetwork } from './trackNetwork';

/**
 * The junction and the run beyond it, following `nextTile`, until
 * `clearTiles` plain tiles have passed since the last junction; null if the
 * run would be longer than the whole network (junctions all the way round).
 */
export function clearanceRunFrom(network: TrackNetwork, junction: number, clearTiles: number, nextTile: (from: number) => number | null): number[] | null {
  const run = [junction];
  let plainSinceJunction = 0;
  let current = junction;
  while (plainSinceJunction < clearTiles) {
    const next = nextTile(current);
    if (next === null || run.length > network.tiles.length) {
      return null;
    }
    run.push(next);
    plainSinceJunction = isJunction(network, next) ? 0 : plainSinceJunction + 1;
    current = next;
  }
  return run;
}

/** The longest clearance run from any junction, whichever way trains go; Infinity if some run never ends. */
export function longestClearanceRunTiles(network: TrackNetwork, clearTiles: number): number {
  const states = clearTiles + 1;
  // Longest run still to go from (tile, plain tiles still needed), or NaN while being worked out (a cycle).
  const memo = new Float64Array(network.tiles.length * states).fill(-1);
  const longestFrom = (tile: number, stillNeeded: number): number => {
    if (stillNeeded === 0) {
      return 0;
    }
    const state = tile * states + stillNeeded;
    const known = memo[state] ?? -1;
    if (Number.isNaN(known)) {
      return Number.POSITIVE_INFINITY;
    }
    if (known >= 0) {
      return known;
    }
    memo[state] = Number.NaN;
    let longest = 0;
    for (const next of network.exits[tile] ?? []) {
      const needed = isJunction(network, next) ? clearTiles : stillNeeded - 1;
      longest = Math.max(longest, 1 + longestFrom(next, needed));
    }
    memo[state] = longest;
    return longest;
  };
  let longest = 0;
  network.tiles.forEach((_trackTile, index) => {
    if (isJunction(network, index)) {
      longest = Math.max(longest, 1 + longestFrom(index, clearTiles));
    }
  });
  return longest;
}
