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

/**
 * The groups of tiles in which every tile reaches every other, among the
 * tiles marked in `kept` (Kosaraju's method: finishing order forwards, then
 * groups backwards). Each group is a list of tile indices in map order.
 */
export function stronglyConnectedGroups(network: TrackNetwork, kept: Uint8Array): number[][] {
  const tileCount = network.tiles.length;
  const finished: number[] = [];
  const visited = new Uint8Array(tileCount);
  for (let start = 0; start < tileCount; start += 1) {
    if (kept[start] !== 1 || visited[start] === 1) {
      continue;
    }
    const stack: { tile: number; nextExit: number }[] = [{ tile: start, nextExit: 0 }];
    visited[start] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top === undefined) {
        break;
      }
      const exit = network.exits[top.tile]?.[top.nextExit];
      top.nextExit += 1;
      if (exit === undefined) {
        finished.push(top.tile);
        stack.pop();
      } else if (kept[exit] === 1 && visited[exit] !== 1) {
        visited[exit] = 1;
        stack.push({ tile: exit, nextExit: 0 });
      }
    }
  }
  const groupOf = new Int32Array(tileCount).fill(-1);
  const groups: number[][] = [];
  for (const root of finished.reverse()) {
    if (groupOf[root] !== -1) {
      continue;
    }
    const group: number[] = [];
    const queue = [root];
    groupOf[root] = groups.length;
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head] ?? root;
      group.push(current);
      for (const previous of network.entries[current] ?? []) {
        if (kept[previous] === 1 && groupOf[previous] === -1) {
          groupOf[previous] = groups.length;
          queue.push(previous);
        }
      }
    }
    groups.push(group.sort((first, second) => first - second));
  }
  return groups;
}
