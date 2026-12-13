// Track in service going dormant: what is left off every circuit when a
// stretch is taken up. Each tile keeps the rails it had to its neighbours
// that are still track (dormant, or in service at the line's ends), losing
// its direction; a junction left with three ways keeps its straight way
// and loses its side. Dormant track that pointed at a tile now dormant is
// linked back to it while the tile has room, and is left open where it has
// not, so no dormant tile has more than two links.

import { edgeTowards, oppositeEdge, stepFrom, tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { withoutLooseLinks } from './dormantJoining';
import type { DormantTrackTile, LoopRailway, LoopTrackTile } from './loopRailwayState';
import { buildNetwork, entryEdgesOf } from './trackNetwork';

/** The dormant track once `goingDormant` (tiles of `before`, no longer in service) has joined it. */
export function trackGoneDormant(railway: LoopRailway, before: Readonly<Record<string, LoopTrackTile>>, goingDormant: readonly TileCoordinate[]): Record<string, DormantTrackTile> {
  const network = buildNetwork(before);
  const goingKeys = new Set(goingDormant.map(tileKey));
  const isStillTrack = (tile: TileCoordinate) => goingKeys.has(tileKey(tile)) || railway.track[tileKey(tile)] !== undefined;
  const dormant: Record<string, DormantTrackTile> = { ...railway.dormantTrack };
  for (const tile of goingDormant) {
    const index = network.indexByKey.get(tileKey(tile));
    const trackTile = index === undefined ? undefined : network.tiles[index];
    if (index === undefined || trackTile === undefined) {
      continue;
    }
    const edges = [...new Set([...entryEdgesOf(network, index), ...trackTile.exitEdges])].filter((edge) => isStillTrack(stepFrom(tile, edge)));
    dormant[tileKey(tile)] = {
      tile: { ...tile },
      railLevel: trackTile.railLevel,
      isBridge: trackTile.isBridge,
      hasLevelCrossing: trackTile.hasLevelCrossing,
      links: atMostTwo(edges),
      stretchId: null,
    };
  }
  linkBackToNewlyDormant(dormant, goingKeys);
  return withoutLooseLinks({ ...railway, dormantTrack: dormant });
}

/** A junction's three ways become its straight way. */
function atMostTwo(edges: readonly TileEdge[]): TileEdge[] {
  if (edges.length <= 2) {
    return [...edges];
  }
  const straight = edges.find((edge) => edges.includes(oppositeEdge(edge)));
  return straight === undefined ? edges.slice(0, 2) : [straight, oppositeEdge(straight)];
}

/** Dormant tiles that pointed at track now dormant become linked both ways, where the newly dormant tile has room. */
function linkBackToNewlyDormant(dormant: Record<string, DormantTrackTile>, goingKeys: ReadonlySet<string>): void {
  for (const [key, trackTile] of Object.entries(dormant)) {
    if (goingKeys.has(key)) {
      continue;
    }
    for (const edge of trackTile.links) {
      const across = dormant[tileKey(stepFrom(trackTile.tile, edge))];
      const back = across === undefined ? null : edgeTowards(across.tile, trackTile.tile);
      if (across !== undefined && back !== null && goingKeys.has(tileKey(across.tile)) && !across.links.includes(back) && across.links.length < 2) {
        dormant[tileKey(across.tile)] = { ...across, links: [...across.links, back] };
      }
    }
  }
}
