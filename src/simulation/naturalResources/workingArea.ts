// A producer's working area: the tiles of its ground it can harvest. Those
// are the tiles of that ground within its working radius, on its island,
// or of the open sea, which belongs to no island and may be fished from any
// shore, with no building, track or road on them: the line's and road's own tiles
// were cleared when they were laid. The same measure, for a site not yet
// built on, tells guidance how much land a new producer would find.

import type { BuildingKind, GameData, NaturalResourceDefinition } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import type { LoopRailway } from '../loopRailway';
import { roadAt } from '../roads/roadState';
import { tileAt } from '../world/tileMap';
import type { IslandId } from '../entityIds';
import type { Tile, TileCoordinate } from '../world/worldState';
import { tileKey } from '../railway/tileSteps';
import { amountOnTile, groundHarvestedBy, tileIndexOf } from './groundRules';

export interface WorkedTile {
  readonly tileIndex: number;
  /** Straight-line distance from the producer, in tiles. */
  readonly distanceTiles: number;
}

/** The tiles the producer harvests, nearest first (ties in map order, so the order never varies). */
export function workedTilesOf(state: GameState, ground: NaturalResourceDefinition, producer: Building): WorkedTile[] {
  return workedTilesAround(state, ground, producer.tile, producer.islandId);
}

/**
 * Units a producer of the kind would find in its working area if built on
 * the site now (the site's own tile is covered by the building); null for a
 * building that harvests nothing. Guidance uses it to prefer sites with
 * land enough to keep a producer going.
 */
export function landInReachOfSite(state: GameState, data: GameData, kind: BuildingKind, site: TileCoordinate, islandId: IslandId): number | null {
  const ground = groundHarvestedBy(data, kind);
  if (ground === null) {
    return null;
  }
  const covered = workedTilesAround(state, ground, site, islandId).filter((worked) => worked.distanceTiles > 0);
  return stockOf(state, ground, covered).stock;
}

function workedTilesAround(state: GameState, ground: NaturalResourceDefinition, centre: TileCoordinate, islandId: IslandId): WorkedTile[] {
  const radius = ground.workingRadiusTiles;
  const railway = state.railways[islandId];
  const worked: WorkedTile[] = [];
  for (let rowOffset = -radius; rowOffset <= radius; rowOffset += 1) {
    for (let columnOffset = -radius; columnOffset <= radius; columnOffset += 1) {
      const coordinate = { column: centre.column + columnOffset, row: centre.row + rowOffset };
      const tile = tileAt(state.map, coordinate);
      if (tile !== null && tile.terrain === ground.terrain && isWithinReachOf(tile, islandId) && tile.buildingId === null && !isClearedForTransport(state, railway, coordinate)) {
        worked.push({ tileIndex: tileIndexOf(state, coordinate), distanceTiles: Math.hypot(columnOffset, rowOffset) });
      }
    }
  }
  return worked.sort((first, second) => first.distanceTiles - second.distanceTiles || first.tileIndex - second.tileIndex);
}

/** Track, in service or dormant, or a road lies on the tile. */
function isClearedForTransport(state: GameState, railway: LoopRailway | undefined, coordinate: TileCoordinate): boolean {
  const key = tileKey(coordinate);
  const hasTrack = railway !== undefined && (railway.track[key] !== undefined || railway.dormantTrack[key] !== undefined);
  return hasTrack || roadAt(state.roads, coordinate) !== null;
}

/** The island's own land, or the sea, which has no island of its own. */
function isWithinReachOf(tile: Tile, islandId: IslandId): boolean {
  return tile.islandId === islandId || tile.islandId === null;
}

/** Units left on the worked tiles, and what they hold when full. */
export function stockOf(state: GameState, ground: NaturalResourceDefinition, workedTiles: readonly WorkedTile[]): { stock: number; fullStock: number } {
  const stock = workedTiles.reduce((total, worked) => total + amountOnTile(state, ground, worked.tileIndex), 0);
  return { stock, fullStock: workedTiles.length * ground.fullAmountPerTile };
}
