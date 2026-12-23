// The world's own resources: how much a tile of forest, rock, ore, fertile
// soil or inshore sea holds, how a producer draws it down, and how it grows back. One rule
// per kind of ground, so each can be tuned on its own later. The rules
// themselves live in src/simulation/naturalResources.
//
// Every tile of a harvested ground starts full. A producer takes its batch
// from the tiles in its working area, the nearest well-stocked ones first.
// Tiles grow back on their own, slowly when bare and quicker when they and
// their neighbours are thick with growth, and slow again as they near full.
// Tuned so one producer on a decent patch settles at about two thirds full
// and keeps working for ever, while two or three crowded on one patch strip
// it in ten minutes or so.

import type { BuildingKind } from './buildings';
import type { ResourceKind } from './resources';
import type { TerrainKind } from './terrain';

export interface NaturalResourceDefinition {
  /** The ground that holds the resource. */
  readonly terrain: TerrainKind;
  /** The producer that harvests it. */
  readonly harvestedBy: BuildingKind;
  /** The good one unit of it becomes: a unit taken from the land is a unit in the producer's store. */
  readonly good: ResourceKind;
  /** What a full tile holds, in units of the good. */
  readonly fullAmountPerTile: number;
  /** Tiles at most this far from the producer (diagonal steps counting one) are in its working area. */
  readonly workingRadiusTiles: number;
  /**
   * The fastest a tile can grow back, as a share of full per minute, before
   * the brakes below: growth is this × (1 − share) × vigour.
   */
  readonly regrowthSharePerMinute: number;
  /**
   * Vigour of a bare tile with nothing growing round it: seeds blown in
   * from afar. Vigour is this plus the rest split between the tile's own
   * growth and the average of its neighbours of the same ground.
   */
  readonly bareGroundVigour: number;
  /** Of the vigour beyond bare ground, the share that comes from neighbours (the rest from the tile itself). */
  readonly neighbourVigourShare: number;
  /**
   * Below this share of full in its working area a producer slows in
   * proportion (half this share, half speed); with less than one batch left
   * in reach it stops.
   */
  readonly slowsBelowShareOfFull: number;
  /**
   * The nearest tiles are worked first, but each tile of distance makes a
   * tile look this much (as a share of full) less worth working, so a forest
   * thins outward from the camp instead of being cleared tile by tile.
   */
  readonly preferenceLostPerTileOfDistance: number;
}

/** Shared by every ground for now; each kind may be given its own values. */
const commonGrowth = {
  regrowthSharePerMinute: 0.33,
  bareGroundVigour: 0.05,
  neighbourVigourShare: 0.5,
  slowsBelowShareOfFull: 0.3,
  preferenceLostPerTileOfDistance: 0.12,
} as const;

export interface NaturalResourceSettings {
  /** One rule per harvested ground. */
  readonly grounds: readonly NaturalResourceDefinition[];
  /**
   * How long, in seconds, the measured change of a producer's stock in
   * reach is averaged over, so one batch felled does not swing the verdict.
   */
  readonly stockTrendAveragingSeconds: number;
  /**
   * A site with less than this many full tiles' worth of its ground in reach
   * soon runs thin: suggested sites with at least this much come first.
   */
  readonly soundSiteTilesOfGround: number;
}

export const naturalResourceSettings: NaturalResourceSettings = {
  // Full amounts are set so that one producer, fully staffed, on a decent
  // patch (about nine forest, six rock, eight soil or five ore tiles in
  // reach) settles about 65% full: 162 units of forest at 12 wood a minute.
  // They scale with the producers' output (buildings.ts): change one, change both.
  grounds: [
    { terrain: 'forest', harvestedBy: 'lumberCamp', good: 'wood', fullAmountPerTile: 18, workingRadiusTiles: 2, ...commonGrowth },
    { terrain: 'rock', harvestedBy: 'quarry', good: 'stone', fullAmountPerTile: 18, workingRadiusTiles: 2, ...commonGrowth },
    // Fields spread wider than a camp's or a quarry's reach, so a farm on a thin patch of soil still feeds itself.
    { terrain: 'fertileSoil', harvestedBy: 'farm', good: 'food', fullAmountPerTile: 34, workingRadiusTiles: 3, ...commonGrowth },
    { terrain: 'ironOreDeposit', harvestedBy: 'ironMine', good: 'ironOre', fullAmountPerTile: 33, workingRadiusTiles: 2, ...commonGrowth },
    { terrain: 'coalSeam', harvestedBy: 'coalMine', good: 'coal', fullAmountPerTile: 33, workingRadiusTiles: 2, ...commonGrowth },
    { terrain: 'clayBed', harvestedBy: 'clayPit', good: 'clay', fullAmountPerTile: 33, workingRadiusTiles: 2, ...commonGrowth },
    { terrain: 'copperLode', harvestedBy: 'copperMine', good: 'copper', fullAmountPerTile: 33, workingRadiusTiles: 2, ...commonGrowth },
    { terrain: 'aetherVein', harvestedBy: 'crystalMine', good: 'aether', fullAmountPerTile: 24, workingRadiusTiles: 2, ...commonGrowth },
    // The sea belongs to no island: any shore may fish it. A fishery on a straight coast reaches about
    // twenty tiles, and shoals wander in from the open water beyond, so it settles fuller than a field;
    // a narrow river or inlet holds few fish.
    { terrain: 'ocean', harvestedBy: 'fishery', good: 'fish', fullAmountPerTile: 12, workingRadiusTiles: 3, ...commonGrowth },
  ],
  stockTrendAveragingSeconds: 90,
  soundSiteTilesOfGround: 4,
};
