// Measures of a one-way network that the rules need: how many tiles along
// the track one tile lies from another, how many independent circuits the
// network has, and its shortest circuit, which bounds how many trains it
// can hold without ever jamming (see trainCapacity).

import type { TrackNetwork } from './trackNetwork';
import { isJunction } from './trackNetwork';

export const unreachableSteps = -1;

/** Steps along the track from `start` to every tile (forwards), or from every tile to `start` (backwards). */
export function stepsAlongTrack(network: TrackNetwork, start: number, direction: 'forwards' | 'backwards'): Int32Array {
  const links = direction === 'forwards' ? network.exits : network.entries;
  const steps = new Int32Array(network.tiles.length).fill(unreachableSteps);
  steps[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? 0;
    for (const next of links[current] ?? []) {
      if (steps[next] === unreachableSteps) {
        steps[next] = (steps[current] ?? 0) + 1;
        queue.push(next);
      }
    }
  }
  return steps;
}

/** Independent circuits: one for the first loop and one for each side loop since (links − tiles + 1). */
export function circuitCount(network: TrackNetwork): number {
  if (network.tiles.length === 0) {
    return 0;
  }
  const links = network.exits.reduce((total, exits) => total + exits.length, 0);
  return links - network.tiles.length + 1;
}

/**
 * The length in tiles of the shortest circuit, or 0 for no track. Every
 * circuit of a network with junctions passes through one, so the search
 * starts only from junctions; a network without any is a single loop.
 */
export function shortestCircuitTiles(network: TrackNetwork): number {
  const junctions = network.tiles.map((_tile, index) => index).filter((index) => isJunction(network, index));
  if (junctions.length === 0) {
    return network.tiles.length;
  }
  let shortest = Number.POSITIVE_INFINITY;
  for (const junction of junctions) {
    const backwards = stepsAlongTrack(network, junction, 'backwards');
    for (const next of network.exits[junction] ?? []) {
      const back = backwards[next] ?? unreachableSteps;
      if (back !== unreachableSteps) {
        shortest = Math.min(shortest, back + 1);
      }
    }
  }
  return Number.isFinite(shortest) ? shortest : 0;
}

/** The tile count of the track: its length in tiles. */
export function trackLengthTiles(network: TrackNetwork): number {
  return network.tiles.length;
}
