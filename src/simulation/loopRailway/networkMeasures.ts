// Measures of a one-way network that the rules need: how many independent
// circuits the network has, and the groups of tiles in which every tile
// reaches every other.

import type { TrackNetwork } from './trackNetwork';

/** Independent circuits: one for the first loop and one for each side loop since (links − tiles + 1). */
export function circuitCount(network: TrackNetwork): number {
  if (network.tiles.length === 0) {
    return 0;
  }
  const links = network.exits.reduce((total, exits) => total + exits.length, 0);
  return links - network.tiles.length + 1;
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
