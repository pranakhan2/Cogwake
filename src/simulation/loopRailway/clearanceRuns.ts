// A train never enters a junction unless it can clear it: before it holds a
// junction tile it must hold the run of track beyond, long enough for its
// tail to clear the junction. If another junction lies in that run, the run
// goes on until the tail clears that one too. So no train ever stands
// across a junction, where it would block the other line through it.
// Where runs could go round for ever (junctions too close all the way
// round), trains may not run at all (trainCapacity).

import { isJunction, type TrackNetwork } from './trackNetwork';

/**
 * A clearance run from the junction with every tile free, trying the ways on
 * at each junction in the order `exitsInTurn` gives (one way only, or all of
 * them best first); null if there is none.
 */
export function freeClearanceRun(
  network: TrackNetwork,
  junction: number,
  clearTiles: number,
  exitsInTurn: (from: number) => readonly number[],
  isFree: (index: number) => boolean,
): number[] | null {
  const states = clearTiles + 1;
  // (tile, plain tiles still needed) from which no free run goes on: worth remembering, as runs meet again.
  const deadEnds = new Set<number>();
  const run: number[] = [];
  const goOn = (tile: number, stillNeeded: number): boolean => {
    const state = tile * states + stillNeeded;
    if (deadEnds.has(state) || run.length > network.tiles.length || !isFree(tile)) {
      return false;
    }
    run.push(tile);
    if (stillNeeded === 0) {
      return true;
    }
    for (const next of exitsInTurn(tile)) {
      if (goOn(next, isJunction(network, next) ? clearTiles : stillNeeded - 1)) {
        return true;
      }
    }
    run.pop();
    deadEnds.add(state);
    return false;
  };
  return goOn(junction, clearTiles) ? run : null;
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
