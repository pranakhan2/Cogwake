// Read-only questions about a producer's working area, so the inspector can
// tell the player in the simulation's own terms whether the land will hold:
// how fast it grows back now, how fast it is being taken, the most it could
// grow back, and where the stock would settle if the harvest went on as now.

import type { GameData, NaturalResourceDefinition } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { groundHarvestedBy } from './groundRules';
import { regrowthSharePerMinute } from './regrowth';
import { workedTilesOf, type WorkedTile } from './workingArea';

export interface StockOutlook {
  readonly ground: NaturalResourceDefinition;
  /** Units left in the working area, and what it holds when full (0 when no tile of its ground is left to work). */
  readonly stock: number;
  readonly fullStock: number;
  /** How fast the land lets the producer work, from 1 down to 0. */
  readonly pace: number;
  /** Measured change of the stock in reach, in units per minute (averaged). */
  readonly stockChangePerMinute: number;
  /** Units per minute the worked tiles grow back right now. */
  readonly regrowthPerMinute: number;
  /** Units per minute being taken from them, by this producer and any sharing the tiles: regrowth less the change. */
  readonly harvestPerMinute: number;
  /** The most the worked tiles could grow back in a minute, were they all at their most vigorous. */
  readonly mostRegrowthPerMinute: number;
  /** The share of full the stock would settle at if the harvest went on as now; null if it outruns the most the land can grow. */
  readonly settlesAtShare: number | null;
  /** Other producers of the same kind working some of the same tiles. */
  readonly sharingProducerIds: readonly BuildingId[];
}

/** The outlook for a producer that harvests the land and has been measured; null otherwise. */
export function stockOutlookOf(state: GameState, data: GameData, producer: Building): StockOutlook | null {
  const ground = groundHarvestedBy(data, producer.kind);
  const record = state.naturalResources.producers[producer.id];
  if (ground === null || record === undefined) {
    return null;
  }
  const workedTiles = workedTilesOf(state, ground, producer);
  const regrowthPerMinute = workedTiles.reduce((total, worked) => total + regrowthSharePerMinute(state, ground, worked.tileIndex) * ground.fullAmountPerTile, 0);
  const harvestPerMinute = Math.max(0, regrowthPerMinute - record.stockChangePerMinute);
  return {
    ground,
    stock: record.stockInReach,
    fullStock: record.fullStockInReach,
    pace: record.pace,
    stockChangePerMinute: record.stockChangePerMinute,
    regrowthPerMinute,
    harvestPerMinute,
    mostRegrowthPerMinute: record.fullStockInReach * ground.regrowthSharePerMinute * mostVigorousGrowth(ground),
    settlesAtShare: settlingShare(ground, harvestPerMinute, record.fullStockInReach),
    sharingProducerIds: producersSharingTiles(state, ground, producer, workedTiles),
  };
}

/**
 * Of (1 − share) × vigour on a patch where every tile has the same share,
 * the largest it gets: growth is quickest on a half-thinned patch.
 */
function mostVigorousGrowth(ground: NaturalResourceDefinition): number {
  const bare = ground.bareGroundVigour;
  const quickestShare = (1 - 2 * bare) / (2 * (1 - bare));
  return evenPatchGrowth(ground, quickestShare);
}

/** (1 − share) × vigour for a patch whose tiles all stand at `share`. */
function evenPatchGrowth(ground: NaturalResourceDefinition, share: number): number {
  const bare = ground.bareGroundVigour;
  return (1 - share) * (bare + (1 - bare) * share);
}

/**
 * Where regrowth would match the harvest on an even patch: the upper root of
 * regrowthSharePerMinute × fullStock × (1 − s)(b + (1 − b)s) = harvest.
 */
function settlingShare(ground: NaturalResourceDefinition, harvestPerMinute: number, fullStock: number): number | null {
  if (fullStock <= 0) {
    return null;
  }
  const bare = ground.bareGroundVigour;
  const needed = harvestPerMinute / (ground.regrowthSharePerMinute * fullStock);
  const discriminant = (1 - 2 * bare) ** 2 - 4 * (1 - bare) * (needed - bare);
  if (discriminant < 0) {
    return null;
  }
  return Math.min(1, ((1 - 2 * bare) + Math.sqrt(discriminant)) / (2 * (1 - bare)));
}

function producersSharingTiles(state: GameState, ground: NaturalResourceDefinition, producer: Building, workedTiles: readonly WorkedTile[]): BuildingId[] {
  const ownTiles = new Set(workedTiles.map((worked) => worked.tileIndex));
  return Object.values(state.buildings)
    .filter((other) => other.id !== producer.id && other.kind === producer.kind)
    .filter((other) => workedTilesOf(state, ground, other).some((worked) => ownTiles.has(worked.tileIndex)))
    .map((other) => other.id);
}
