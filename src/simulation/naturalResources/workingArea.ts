// A producer's working area: the tiles of its ground it can harvest. Those
// are the tiles of that ground within its working radius, on its island,
// with no building, track or road on them: the line's and road's own tiles
// were cleared when they were laid.

import type { NaturalResourceDefinition } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { GameState } from '../GameState';
import { allTrackTiles } from '../railway/railwayLayout';
import { roadAt } from '../roads/roadState';
import { tileAt } from '../world/tileMap';
import { tileKey } from '../railway/tileSteps';
import { amountOnTile, tileIndexOf } from './groundRules';

export interface WorkedTile {
  readonly tileIndex: number;
  /** Straight-line distance from the producer, in tiles. */
  readonly distanceTiles: number;
}

/** The tiles the producer harvests, nearest first (ties in map order, so the order never varies). */
export function workedTilesOf(state: GameState, ground: NaturalResourceDefinition, producer: Building): WorkedTile[] {
  const radius = ground.workingRadiusTiles;
  const railway = state.railways[producer.islandId];
  const trackKeys = new Set((railway === undefined ? [] : allTrackTiles(railway)).map((trackTile) => tileKey(trackTile.tile)));
  const worked: WorkedTile[] = [];
  for (let rowOffset = -radius; rowOffset <= radius; rowOffset += 1) {
    for (let columnOffset = -radius; columnOffset <= radius; columnOffset += 1) {
      const coordinate = { column: producer.tile.column + columnOffset, row: producer.tile.row + rowOffset };
      const tile = tileAt(state.map, coordinate);
      const isClearedForTransport = trackKeys.has(tileKey(coordinate)) || roadAt(state.roads, coordinate) !== null;
      if (tile !== null && tile.terrain === ground.terrain && tile.islandId === producer.islandId && tile.buildingId === null && !isClearedForTransport) {
        worked.push({ tileIndex: tileIndexOf(state, coordinate), distanceTiles: Math.hypot(columnOffset, rowOffset) });
      }
    }
  }
  return worked.sort((first, second) => first.distanceTiles - second.distanceTiles || first.tileIndex - second.tileIndex);
}

/** Units left on the worked tiles, and what they hold when full. */
export function stockOf(state: GameState, ground: NaturalResourceDefinition, workedTiles: readonly WorkedTile[]): { stock: number; fullStock: number } {
  const stock = workedTiles.reduce((total, worked) => total + amountOnTile(state, ground, worked.tileIndex), 0);
  return { stock, fullStock: workedTiles.length * ground.fullAmountPerTile };
}
