// GameState types for roads. Roads are a set of tiles: two road tiles that
// share an edge are joined, so roads branch and loop freely. A road over
// water is a bridge, whose deck is level with the bank it starts from.
// Integration adds one RoadNetwork to the GameState for the whole map.

import type { IslandId } from '../entityIds';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';

export interface RoadTile {
  readonly tile: TileCoordinate;
  /** The island the road belongs to (a bridge's water tile has none of its own). */
  readonly islandId: IslandId;
  /** Height of the road surface in levels: the ground, or a bridge's deck. */
  readonly level: number;
  readonly isBridge: boolean;
}

export interface RoadNetwork {
  /** Keyed by tileKey ("column,row"). */
  readonly tilesByKey: Record<string, RoadTile>;
  /**
   * Counts every change to the roads. Travel-time caches compare it to
   * notice that paths must be searched again.
   */
  revision: number;
}

export function createEmptyRoadNetwork(): RoadNetwork {
  return { tilesByKey: {}, revision: 0 };
}

export function roadAt(roads: RoadNetwork, tile: TileCoordinate): RoadTile | null {
  return roads.tilesByKey[tileKey(tile)] ?? null;
}

export function hasRoad(roads: RoadNetwork, tile: TileCoordinate): boolean {
  return roadAt(roads, tile) !== null;
}

export function roadTilesOnIsland(roads: RoadNetwork, islandId: IslandId): RoadTile[] {
  return Object.values(roads.tilesByKey).filter((road) => road.islandId === islandId);
}
