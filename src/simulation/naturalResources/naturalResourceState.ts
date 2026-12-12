// GameState types for the land's own resources: how much each tile of
// forest, rock, ore or fertile soil still holds, and what each producer
// drawing on the land last measured in its working area.

import type { BuildingId } from '../entityIds';

export interface NaturalResources {
  /**
   * What each harvested tile holds, in units of its good, by tile index
   * (row-major, as in the tile map). Only tiles below full are listed: a
   * tile missing here is full, so a new world (or an older save) starts
   * with every tile full and a save stays small.
   */
  readonly amountByTileIndex: Record<number, number>;
  /** Each producer that harvests the land, by building id, once it has worked a tick complete. */
  readonly producers: Record<BuildingId, ProducerHarvest>;
}

export interface ProducerHarvest {
  /** Batches the producer had finished when its harvest was last taken from the land. */
  batchesHarvested: number;
  /**
   * How fast the land lets it work, from 1 (plenty in reach) down to 0 (less
   * than one batch left in reach). Production multiplies its speed by this.
   */
  pace: number;
  /** Units left on the tiles in its working area. */
  stockInReach: number;
  /** Units those tiles hold when full. */
  fullStockInReach: number;
  /**
   * How fast the stock in reach is changing, in units per minute: positive
   * while it grows back faster than it is taken. Averaged over
   * `stockTrendAveragingSeconds`, so single batches do not swing it.
   */
  stockChangePerMinute: number;
}

/** The land of a new world: every tile full, nobody harvesting yet. */
export function createUntouchedNaturalResources(): NaturalResources {
  return { amountByTileIndex: {}, producers: {} };
}
