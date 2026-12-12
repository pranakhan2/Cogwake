// The rule every change to the loop railway must keep (docs/LOOP_RAILWAY.md):
// every piece is straight, a curve, a diverge (one way in, two out) or a
// merge (two in, one out), junctions sit on straight track with a side track,
// no exit leads off the track, no station stands on anything but plain
// straight track, and from any tile a train can reach every other tile
// (the network is strongly connected), so there are no dead ends. An empty
// network keeps the rule too.

import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopTrackTile } from './loopRailwayState';
import { buildNetwork, shapeOf, type TrackNetwork } from './trackNetwork';

export type NetworkProblem =
  | { readonly kind: 'exitLeadsOffTrack'; readonly tile: TileCoordinate }
  | { readonly kind: 'notALegalPiece'; readonly tile: TileCoordinate }
  | { readonly kind: 'cannotReachEverywhere'; readonly tile: TileCoordinate }
  | { readonly kind: 'stationOffStraightTrack'; readonly tile: TileCoordinate };

export function findNetworkProblems(railway: LoopRailway): NetworkProblem[] {
  const network = buildNetwork(railway.track);
  const problems = findTrackProblems(railway.track, network);
  for (const station of Object.values(railway.stations)) {
    const index = network.indexByKey.get(tileKey(station.tile));
    if (index === undefined || shapeOf(network, index) !== 'straight') {
      problems.push({ kind: 'stationOffStraightTrack', tile: station.tile });
    }
  }
  return problems;
}

/** Problems with the track alone; empty when it keeps the rule. */
export function findTrackProblems(track: Readonly<Record<string, LoopTrackTile>>, network: TrackNetwork = buildNetwork(track)): NetworkProblem[] {
  const problems: NetworkProblem[] = [];
  network.tiles.forEach((trackTile, index) => {
    if ((network.exits[index]?.length ?? 0) !== trackTile.exitEdges.length) {
      problems.push({ kind: 'exitLeadsOffTrack', tile: trackTile.tile });
    } else if (shapeOf(network, index) === null) {
      problems.push({ kind: 'notALegalPiece', tile: trackTile.tile });
    }
  });
  const unreachable = firstTileNotReachingEverywhere(network);
  if (unreachable !== null) {
    problems.push({ kind: 'cannotReachEverywhere', tile: unreachable });
  }
  return problems;
}

/** A tile that cannot reach, or be reached from, the first tile; null when the network is strongly connected. */
function firstTileNotReachingEverywhere(network: TrackNetwork): TileCoordinate | null {
  if (network.tiles.length === 0) {
    return null;
  }
  const forwards = reachableFrom(0, network.exits, network.tiles.length);
  const backwards = reachableFrom(0, network.entries, network.tiles.length);
  const missed = network.tiles.findIndex((_tile, index) => forwards[index] !== 1 || backwards[index] !== 1);
  return missed === -1 ? null : (network.tiles[missed]?.tile ?? null);
}

/** Marks (with 1) every tile reachable from `start` following `links`. */
export function reachableFrom(start: number, links: readonly (readonly number[])[], tileCount: number): Uint8Array {
  const reached = new Uint8Array(tileCount);
  const queue = [start];
  reached[start] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    for (const next of links[queue[head] ?? 0] ?? []) {
      if (reached[next] !== 1) {
        reached[next] = 1;
        queue.push(next);
      }
    }
  }
  return reached;
}
