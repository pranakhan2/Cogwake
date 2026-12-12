// GameState types for the hand-drawn railway (GAME_DESIGN.md section 8).
//
// Each island has at most one railway: one main line, open or closed into a
// loop, with dead-end branches leaving it at junctions, stations on straight
// track, and any number of trains. Track is stored as ordered lists of tiles;
// the piece on each tile (straight, curve, junction, buffer stop) follows from
// its neighbours in those lists (see trackPieces). Everything is plain data
// keyed by id, and sits in the GameState as `railways: Record<IslandId, Railway>`.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { WagonKind } from '../../game-data/railway';
import type { IslandId, WorkerId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';

export type BranchId = string;
export type RailwayStationId = string;
export type TrainId = string;

/** Kinds of entity the railway issues ids for, as in entityIds ("train-12"). */
export type RailwayEntityCategory = 'branch' | 'railwayStation' | 'train';

/** Hands out a new, never used id: in the game, `(category) => issueEntityId(state, category)`. */
export type IssueRailwayId = (category: RailwayEntityCategory) => string;

export interface TrackTile {
  readonly tile: TileCoordinate;
  /** The level the rails lie at: the ground's level, or for a bridge the level of its banks. */
  readonly railLevel: number;
  /** Track over water. Bridges are straight and level. */
  readonly isBridge: boolean;
  /** A road crosses the track here at right angles. Set when track is laid over a road, or by setLevelCrossing. */
  hasLevelCrossing: boolean;
}

export interface MainLine {
  /** In order along the line. On a loop the last tile is joined back to the first. */
  tiles: TrackTile[];
  isLoop: boolean;
}

/** A dead-end spur leaving the main line at a junction. */
export interface Branch {
  readonly id: BranchId;
  /** The main-line tile the branch leaves from; it must be a straight piece. */
  readonly junctionTile: TileCoordinate;
  /** From the tile beside the junction out to the buffer stop at the far end. */
  tiles: TrackTile[];
}

/**
 * A platform on one straight tile of track: the game's only kind of station.
 * Its storage is the platform, where goods wait for a train or a cart.
 */
export interface RailwayStation {
  readonly id: RailwayStationId;
  readonly tile: TileCoordinate;
  /** Goods on the platform, at most stationPlatformCapacityPerResource of each. */
  storage: ResourceAmounts;
}

/**
 * The way trains run along the main line, in terms of its tile order. On a
 * loop the player chooses it; on an open line it is the convoy's heading and
 * turns round when the convoy has gathered at the end.
 */
export type MainLineDirection = 'alongTileOrder' | 'againstTileOrder';

/**
 * Where a train is. `tiles` runs from the tile the front is heading into back
 * past the rear; the front lies `frontProgressTiles` (more than 0, at most 1)
 * of the way from the centre of `tiles[1]` to the centre of `tiles[0]`. The
 * cars follow the track back from the front through the listed tiles.
 */
export interface TrainTrail {
  tiles: TileCoordinate[];
  frontProgressTiles: number;
}

export type TrainActivity =
  | { readonly kind: 'running' }
  | { readonly kind: 'atStation'; readonly stationId: RailwayStationId; secondsUntilDeparture: number };

/** A trip up a branch to its end and back. While a train has one, no other train may enter that branch. */
export interface BranchTrip {
  readonly branchId: BranchId;
  phase: 'outbound' | 'returning';
}

/** Why a running train did not move this tick, for the railway panel. */
export type TrainHoldReason =
  | 'trainAhead' // Keeping its distance from the train in front.
  | 'joiningMainLine' // Back from a branch, waiting for a gap to rejoin the main line.
  | 'givingWayAtJunction' // Letting a train back from a branch rejoin first.
  | 'endOfLine'; // At the end of an open line, waiting for the convoy to gather and turn round.

export type TrainService = 'passengersAndFreight' | 'passengersOnly' | 'freightOnly';

/** The player's per-station cargo orders for one train. Anything not listed is decided automatically. */
export interface StationCargoOrders {
  readonly mustLoad: ResourceKind[];
  readonly mustNotLoad: ResourceKind[];
  readonly leaveAboard: ResourceKind[];
}

export interface TrainOverrides {
  skippedStationIds: RailwayStationId[];
  servesBranches: boolean;
  service: TrainService;
  stationCargoOrders: Record<RailwayStationId, StationCargoOrders>;
}

/** Goods aboard a train, bound for one station of its railway (see railwayCargo for loading). */
export interface RailwayCargoLoad {
  readonly resource: ResourceKind;
  amount: number;
  readonly destinationStationId: RailwayStationId;
}

/** Running totals of how a train spent its time, for the railway panel. */
export interface TrainTimeSpent {
  movingSeconds: number;
  atStationSeconds: number;
  behindTrainSeconds: number;
  /** Waiting to rejoin from a branch, or giving way to a train that is. */
  atJunctionSeconds: number;
  atEndOfLineSeconds: number;
}

export interface Train {
  readonly id: TrainId;
  /** Behind the locomotive, in order. */
  readonly wagons: WagonKind[];
  trail: TrainTrail;
  /** False after the train turns round: it runs on with the locomotive pushing from the back. */
  locomotiveAtFront: boolean;
  activity: TrainActivity;
  branchTrip: BranchTrip | null;
  /** Set when the train did not move on its latest tick although it wanted to. */
  holdReason: TrainHoldReason | null;
  overrides: TrainOverrides;
  cargo: RailwayCargoLoad[];
  passengerWorkerIds: WorkerId[];
  /** Total distance moved, in tiles. Never decreases; the 3D world can blend positions with it. */
  odometerTiles: number;
  timeSpent: TrainTimeSpent;
}

/** Throughput counted for the railway panel; unloading and setting down passengers add to it. */
export interface RailwayTally {
  secondsRunning: number;
  /** Goods and passengers moved during the current minute, and during the last full minute. */
  cargoUnitsDeliveredThisMinute: number;
  passengersSetDownThisMinute: number;
  cargoUnitsDeliveredLastMinute: number;
  passengersSetDownLastMinute: number;
  secondsIntoMinute: number;
  /** Sums over time of goods capacity offered and goods aboard, in unit-seconds; their ratio is how full wagons run. */
  cargoCapacityUnitSeconds: number;
  cargoAboardUnitSeconds: number;
}

export interface Railway {
  readonly islandId: IslandId;
  mainLine: MainLine;
  branches: Record<BranchId, Branch>;
  stations: Record<RailwayStationId, RailwayStation>;
  trains: Record<TrainId, Train>;
  mainLineDirection: MainLineDirection;
  tally: RailwayTally;
  /**
   * Set once the island's first loop of track is finished and its free first
   * train has been handed over (see firstTrainGrant). Missing in saves from
   * before the rule, and on an island whose loop is not closed yet.
   */
  firstTrainGrant?: FirstTrainGrant;
}

/** The once-per-island hand-over of the free first train. */
export interface FirstTrainGrant {
  /** The train the company sent; null if the island already ran a train of its own when the loop closed. */
  readonly freeTrainId: TrainId | null;
  /** The tick it was handed over, for the interface's arrival moment. */
  readonly grantedAtTick: number;
}

export function createEmptyRailway(islandId: IslandId): Railway {
  return {
    islandId,
    mainLine: { tiles: [], isLoop: false },
    branches: {},
    stations: {},
    trains: {},
    mainLineDirection: 'alongTileOrder',
    tally: {
      secondsRunning: 0,
      cargoUnitsDeliveredThisMinute: 0,
      passengersSetDownThisMinute: 0,
      cargoUnitsDeliveredLastMinute: 0,
      passengersSetDownLastMinute: 0,
      secondsIntoMinute: 0,
      cargoCapacityUnitSeconds: 0,
      cargoAboardUnitSeconds: 0,
    },
  };
}
