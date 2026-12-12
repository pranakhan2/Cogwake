// What taking up a stretch of track would mean. Track comes up a whole
// stretch at a time: the plain pieces between one junction and the next,
// or the whole loop when there are no junctions. Whatever would be left
// with no way in or no way out (cut off from the biggest remaining circuit)
// must come up too, so the network that remains still has every piece on a
// circuit. Junctions themselves never come up alone; picking one picks the
// stretch on its side.

import { copyTile, oppositeEdge, stepFrom, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopTrackTile } from './loopRailwayState';
import { stronglyConnectedGroups } from './networkMeasures';
import { entryEdgesOf, indexOfTile, isJunction, shapeOf, type TrackNetwork } from './trackNetwork';

export interface TrackStretchRemoval {
  /** The stretch picked, in travel order. */
  readonly stretch: readonly TileCoordinate[];
  /** Further tiles that must come up with it because they would be cut off, in map order. */
  readonly cutOff: readonly TileCoordinate[];
  /** The track left afterwards, keyed by tileKey: junctions that lost a way become plain pieces. */
  readonly remainingTrack: Record<string, LoopTrackTile>;
}

/** The whole stretch the tile lies on, in travel order; null if the tile has no track. */
export function stretchThrough(network: TrackNetwork, tile: TileCoordinate): number[] | null {
  const picked = indexOfTile(network, tile);
  if (picked === null) {
    return null;
  }
  const start = isJunction(network, picked) ? sideNeighbourOf(network, picked) : picked;
  if (start === null) {
    return null;
  }
  const run = [start];
  const inRun = new Set(run);
  for (let next = network.exits[start]?.[0]; next !== undefined && !isJunction(network, next) && !inRun.has(next); next = network.exits[next]?.[0]) {
    run.push(next);
    inRun.add(next);
  }
  for (let previous = network.entries[start]?.[0]; previous !== undefined && !isJunction(network, previous) && !inRun.has(previous); previous = network.entries[previous]?.[0]) {
    run.unshift(previous);
    inRun.add(previous);
  }
  return run;
}

/** For a diverge, the first tile of its side way out; for a merge, the last tile of its side way in. */
function sideNeighbourOf(network: TrackNetwork, junction: number): number | null {
  const shape = shapeOf(network, junction);
  if (shape === 'diverge') {
    // Exits follow exitEdges, straight on first, so the side is the second.
    const side = network.exits[junction]?.[1];
    return side !== undefined && !isJunction(network, side) ? side : null;
  }
  const exitEdge = network.tiles[junction]?.exitEdges[0];
  const entryEdges = entryEdgesOf(network, junction);
  const sideEdge = entryEdges.find((edge) => exitEdge === undefined || edge !== oppositeEdge(exitEdge));
  const side = network.entries[junction]?.[entryEdges.indexOf(sideEdge ?? entryEdges[0] ?? 'north')];
  return side !== undefined && !isJunction(network, side) ? side : null;
}

/** What taking up the stretch through `tile` would take up and leave; null if there is no track there. */
export function stretchRemovalAt(network: TrackNetwork, tile: TileCoordinate): TrackStretchRemoval | null {
  const stretch = stretchThrough(network, tile);
  if (stretch === null) {
    return null;
  }
  const kept = new Uint8Array(network.tiles.length).fill(1);
  stretch.forEach((index) => (kept[index] = 0));
  const keptGroup = new Set(biggestGroup(stronglyConnectedGroups(network, kept)));
  const cutOff = network.tiles.map((_trackTile, index) => index).filter((index) => kept[index] === 1 && !keptGroup.has(index));
  return {
    stretch: stretch.map((index) => tileOf(network, index)),
    cutOff: cutOff.map((index) => tileOf(network, index)),
    remainingTrack: trackOfGroup(network, keptGroup),
  };
}

/** The group with the most tiles; on a tie the one first in map order. A lone tile is no circuit. */
function biggestGroup(groups: readonly number[][]): number[] {
  const circuits = groups.filter((group) => group.length > 1);
  return circuits.reduce<number[]>((best, group) => (group.length > best.length || (group.length === best.length && (group[0] ?? 0) < (best[0] ?? 0)) ? group : best), []);
}

function trackOfGroup(network: TrackNetwork, group: ReadonlySet<number>): Record<string, LoopTrackTile> {
  const track: Record<string, LoopTrackTile> = {};
  for (const index of group) {
    const trackTile = network.tiles[index];
    if (trackTile === undefined) {
      continue;
    }
    const exitEdges = trackTile.exitEdges.filter((edge) => {
      const next = network.indexByKey.get(tileKey(stepFrom(trackTile.tile, edge)));
      return next !== undefined && group.has(next);
    });
    track[tileKey(trackTile.tile)] = { ...trackTile, tile: copyTile(trackTile.tile), exitEdges };
  }
  return track;
}

function tileOf(network: TrackNetwork, index: number): TileCoordinate {
  const trackTile = network.tiles[index];
  return trackTile === undefined ? { column: 0, row: 0 } : copyTile(trackTile.tile);
}
