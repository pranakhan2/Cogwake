// Balance values for roads, walking and hand carts (GAME_DESIGN.md section 8,
// "Roads, carts and walking"). Rules live in src/simulation/roads.
//
// Pace: a worker strolls one tile in two and a half seconds off-road and
// twice as fast on a road. A cart off-road is as
// slow as a walker and three times as fast on a road, so a road is what
// brings a distant quarry into a cart's reach. A slope of one level costs
// double off-road, up or down; a step of two levels cannot be crossed
// off-road at all, and roads climb at most one level per tile.

import type { ResourceAmounts } from './resources';
import { roadRouteDrawing, type RouteDrawingSettings } from './routeDrawing';

/** How fast something moves over the land, off and on roads. */
export interface TravelPace {
  readonly offRoadTilesPerSecond: number;
  readonly onRoadTilesPerSecond: number;
  /** Speed is multiplied by this on an off-road step of one level, up or down. */
  readonly offRoadSlopeSpeedFactor: number;
  /**
   * True for carts: they cross a railway line but never run along it (no
   * step from one track tile to another unless a road runs there). Walkers
   * may follow the track. Absent means false.
   */
  readonly keepsOffTrack?: boolean;
}

export interface CartSettings {
  readonly pace: TravelPace;
  /** Goods a cart carries at once, of one resource. */
  readonly loadUnits: number;
  /** A building is served only if a cart reaches it from its storehouse or station within this many seconds. */
  readonly rangeSeconds: number;
  readonly cartsPerStorehouse: number;
  readonly cartsPerStation: number;
}

export interface RoadSettings {
  readonly roadCostPerTile: ResourceAmounts;
  readonly roadBridgeCostPerTile: ResourceAmounts;
  /** Share of a road's cost given back when it is removed (rounded down per resource). */
  readonly roadRefundFraction: number;
  /** Neighbouring road tiles may differ by at most this many height levels. */
  readonly steepestRoadClimbLevels: number;
  /** The most water tiles one road bridge may span. */
  readonly longestRoadBridgeSpanTiles: number;
  /** A drag that doubles back onto itself within this many tiles is treated as a wobble and cut out. */
  readonly longestDragWiggleTiles: number;
  readonly roadBuildSecondsPerTile: number;
  readonly roadBridgeBuildSecondsPerTile: number;
  readonly walkingPace: TravelPace;
  /**
   * The longest walk on one leg of a journey, and the walk within which a
   * cottage fetches food (8 tiles of flat ground off-road at 0.4 tiles a second).
   */
  readonly walkingRangeSeconds: number;
  /** How the router lays out a road drawn from one place to another. */
  readonly routeDrawing: RouteDrawingSettings;
  readonly carts: CartSettings;
}

export const roadSettings: RoadSettings = {
  roadCostPerTile: { stone: 1 },
  roadBridgeCostPerTile: { wood: 4, stone: 2 },
  roadRefundFraction: 0.75,
  steepestRoadClimbLevels: 1,
  longestRoadBridgeSpanTiles: 2,
  longestDragWiggleTiles: 4,
  roadBuildSecondsPerTile: 1.5,
  roadBridgeBuildSecondsPerTile: 3,
  walkingPace: { offRoadTilesPerSecond: 0.4, onRoadTilesPerSecond: 0.8, offRoadSlopeSpeedFactor: 0.5 },
  walkingRangeSeconds: 20,
  routeDrawing: roadRouteDrawing,
  carts: {
    pace: { offRoadTilesPerSecond: 0.4, onRoadTilesPerSecond: 1.2, offRoadSlopeSpeedFactor: 0.5, keepsOffTrack: true },
    loadUnits: 5,
    rangeSeconds: 20,
    cartsPerStorehouse: 3,
    cartsPerStation: 3,
  },
};
