// Balance numbers for the hand-drawn railway (GAME_DESIGN.md section 8):
// what track, bridges, stations and trains cost, how steep and how long
// track may be, and how fast trains run. Rules live in src/simulation/railway.

import { trackRouteDrawing, type RouteDrawingSettings } from './routeDrawing';
import type { ResourceAmounts } from './resources';

/** The kinds of wagon a player can hitch behind a locomotive. */
export type WagonKind = 'goodsWagon' | 'passengerCarriage';

export interface WagonDefinition {
  readonly kind: WagonKind;
  readonly displayName: string;
  readonly cost: ResourceAmounts;
  readonly emptyWeightTonnes: number;
  /** Units of goods, across all resources. */
  readonly cargoCapacityUnits: number;
  readonly passengerCapacity: number;
}

/** A steel locomotive, fitted to a train in place of its ordinary engine: it pulls more, and climbs better. */
export interface SteelLocomotiveSettings {
  /** Paid on top of the ordinary locomotive's cost, and given back with it when the train is removed. */
  readonly extraCost: ResourceAmounts;
  /** Most wagons it may pull. */
  readonly maximumWagons: number;
  /** As climbingPullTonnes, for this engine. */
  readonly climbingPullTonnes: number;
}

export interface TrainSettings {
  readonly locomotiveCost: ResourceAmounts;
  readonly locomotiveWeightTonnes: number;
  /** Most wagons one ordinary locomotive may pull. */
  readonly maximumWagons: number;
  readonly steelLocomotive: SteelLocomotiveSettings;
  /** Full speed: on the flat, downhill, and the speed every other speed is a share of. */
  readonly flatSpeedTilesPerSecond: number;
  /**
   * Uphill a train runs at full speed × (this ÷ its weight), so heavier trains
   * climb more slowly; never faster than the uphill ceiling below.
   */
  readonly climbingPullTonnes: number;
  /** Even the lightest train slows uphill to at most this share of full speed. */
  readonly uphillSpeedCeilingFraction: number;
  /** Even the heaviest train keeps at least this share of full speed uphill. */
  readonly uphillSpeedFloorFraction: number;
  /** Share of full speed on a bridge ("a little slower on bridges"). */
  readonly bridgeSpeedFraction: number;
  /** Weight of one unit of goods aboard. */
  readonly cargoWeightTonnesPerUnit: number;
  /** How long a train stands at each station it calls at. */
  readonly stationDwellSeconds: number;
  /** Distance between the centres of neighbouring cars, along the rails; one car's length. */
  readonly carSpacingTiles: number;
  /** Clear track a train keeps ahead of it, between its nose and the tile of the train in front. */
  readonly minimumGapTiles: number;
  /** The weight route previews quote lap times for: a locomotive and two empty goods wagons. */
  readonly referenceWagonCount: number;
  /** The wagons of the train the company sends free when an island's first loop of track is finished. */
  readonly freeFirstTrainWagons: readonly WagonKind[];
}

/**
 * What world generation promises about every island: a loop of track can be
 * built that passes within reach of the places a railway must serve.
 */
export interface LoopGuaranteeSettings {
  /** The loop passes a straight, stationable tile this close (counting diagonal steps) to each place. */
  readonly siteReachTiles: number;
  readonly shortestLoopTiles: number;
  readonly longestLoopTiles: number;
}

export interface RailwaySettings {
  /**
   * Ordinary track is sleepers and rails: wood only, so closing the first
   * loop (which brings the free first train) never waits on a quarry.
   * Bridges and stations still need stone.
   */
  readonly trackCostPerTile: ResourceAmounts;
  /** Each tile of bridge over water costs this instead of ordinary track. */
  readonly bridgeCostPerTile: ResourceAmounts;
  readonly stationCost: ResourceAmounts;
  /** The most of each single resource a station's platform holds while it waits for trains or carts. */
  readonly stationPlatformCapacityPerResource: number;
  /**
   * Trains load the goods each station ahead is short of in rounds of at most
   * this many units per good, so one good cannot fill every wagon while
   * another waits.
   */
  readonly loadingRoundUnits: number;
  /** Neighbouring track tiles may differ by at most this many levels; a step of one is a slope. */
  readonly largestClimbBetweenTrackTilesLevels: number;
  /** Most water tiles one straight, level bridge may span. */
  readonly longestBridgeSpanTiles: number;
  /** A loop shorter than this is refused: it would not hold a train with room to move. */
  readonly shortestLoopTiles: number;
  /** A drag that comes back to a tile it left at most this many tiles earlier is a wiggle, and is smoothed out. */
  readonly longestWiggleTiles: number;
  /** Laying is a building job: builders take about this long per tile, in builder-seconds. */
  readonly buildSecondsPerTile: number;
  readonly buildSecondsPerBridgeTile: number;
  /** Builders take about this long to put up a station's platform. */
  readonly buildSecondsPerStation: number;
  /** How the router lays out a route drawn from one place to another. */
  readonly routeDrawing: RouteDrawingSettings;
  readonly trains: TrainSettings;
  readonly loopGuarantee: LoopGuaranteeSettings;
  readonly wagons: Readonly<Record<WagonKind, WagonDefinition>>;
}

export const railwaySettings: RailwaySettings = {
  trackCostPerTile: { wood: 2 },
  bridgeCostPerTile: { wood: 8, stone: 6 },
  stationCost: { wood: 10, stone: 5 },
  stationPlatformCapacityPerResource: 30,
  loadingRoundUnits: 5,
  largestClimbBetweenTrackTilesLevels: 1,
  longestBridgeSpanTiles: 4,
  shortestLoopTiles: 8,
  longestWiggleTiles: 4,
  buildSecondsPerTile: 3,
  buildSecondsPerBridgeTile: 7,
  buildSecondsPerStation: 12,
  routeDrawing: trackRouteDrawing,
  loopGuarantee: { siteReachTiles: 4, shortestLoopTiles: 16, longestLoopTiles: 110 },
  trains: {
    locomotiveCost: { wood: 20, stone: 10 },
    locomotiveWeightTonnes: 12,
    maximumWagons: 6,
    // Eight wagons need a station stretch two tiles longer than six do (stationStretchTiles).
    steelLocomotive: { extraCost: { steel: 10 }, maximumWagons: 8, climbingPullTonnes: 30 },
    flatSpeedTilesPerSecond: 2.6,
    climbingPullTonnes: 18,
    uphillSpeedCeilingFraction: 0.75,
    uphillSpeedFloorFraction: 0.2,
    bridgeSpeedFraction: 0.85,
    cargoWeightTonnesPerUnit: 0.5,
    stationDwellSeconds: 6,
    carSpacingTiles: 0.86,
    minimumGapTiles: 1,
    referenceWagonCount: 2,
    freeFirstTrainWagons: ['goodsWagon', 'passengerCarriage'],
  },
  wagons: {
    goodsWagon: {
      kind: 'goodsWagon',
      displayName: 'Goods wagon',
      cost: { wood: 8, stone: 2 },
      emptyWeightTonnes: 6,
      cargoCapacityUnits: 10,
      passengerCapacity: 0,
    },
    passengerCarriage: {
      kind: 'passengerCarriage',
      displayName: 'Passenger carriage',
      cost: { wood: 10 },
      emptyWeightTonnes: 5,
      cargoCapacityUnits: 0,
      passengerCapacity: 8,
    },
  },
};
