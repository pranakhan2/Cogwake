// GameState types for the loop railway (docs/LOOP_RAILWAY.md).
//
// Each island has at most one network of one-way track on which every piece
// lies on a circuit: from any tile a train can reach every other. Track is
// stored per tile with the edges trains leave it by; the edges they enter by,
// and so the piece's shape (straight, curve, diverge, merge), follow from the
// neighbours (see trackNetwork). The player lays track by hand, a stretch at
// a time; track that is not yet part of a closed circuit is dormant, kept
// apart with no direction, until it is brought round and wakes (waking.ts).
// Everything is plain data keyed by string ids.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { WagonKind } from '../../game-data/railway';
import type { IslandId, WorkerId } from '../entityIds';
import type { TrainTrail } from '../railway/trainTrail';
import type { TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';

export type LoopStationId = string;
export type LoopTrainId = string;
export type TrackStretchId = string;

/** Kinds of entity the loop railway issues ids for ("loopTrain-12"). */
export type LoopRailwayEntityCategory = 'loopStation' | 'loopTrain' | 'trackStretch';

/** Hands out a new, never used id: in the game, `(category) => issueEntityId(state, category)`. */
export type IssueLoopRailwayId = (category: LoopRailwayEntityCategory) => string;

export interface LoopTrackTile {
  readonly tile: TileCoordinate;
  /** The level the rails lie at: the ground's level, or for a bridge the level of its banks. */
  readonly railLevel: number;
  readonly isBridge: boolean;
  /** A road crosses the track here at right angles. */
  hasLevelCrossing: boolean;
  /** The edges trains leave by: one, or two at a diverge (straight on first, then the side). */
  exitEdges: TileEdge[];
}

/**
 * Track laid by hand that is not yet part of a closed circuit: trains do not
 * run on it and it has no direction. Its rails join neighbouring track,
 * dormant or in service, across `links`: two along a line, fewer at an open
 * end. Track in service never links back; a dormant tile beside it simply
 * points at it.
 */
export interface DormantTrackTile {
  readonly tile: TileCoordinate;
  readonly railLevel: number;
  readonly isBridge: boolean;
  /** A road crosses the track here at right angles. */
  hasLevelCrossing: boolean;
  links: TileEdge[];
  /** The stretch whose builders have still to lay this tile; null once it is built. */
  stretchId: TrackStretchId | null;
}

/** A stretch the player drew, paid for and being built tile by tile in the order it was drawn. */
export interface StretchBeingBuilt {
  readonly id: TrackStretchId;
  /** Its new tiles in the order the finger drew them. */
  readonly tiles: readonly TileCoordinate[];
}

/** Where goods on a platform should go. */
export type GoodsDestination =
  | { readonly kind: 'station'; readonly stationId: LoopStationId }
  | { readonly kind: 'anyStationWanting' };

export interface PlatformGoods {
  readonly resource: ResourceKind;
  amount: number;
  readonly destination: GoodsDestination;
  /** The tick the first of these goods arrived, or a train last fetched some of them. */
  waitingSinceTick: number;
}

export interface WaitingPassengers {
  readonly destinationStationId: LoopStationId;
  /** The workers waiting, when integration names them; `count` is what counts. */
  workerIds: WorkerId[];
  count: number;
  waitingSinceTick: number;
}

/** A platform on one straight tile of track, with what waits on it for a train. */
export interface LoopStation {
  readonly id: LoopStationId;
  readonly tile: TileCoordinate;
  goods: PlatformGoods[];
  passengers: WaitingPassengers[];
  /** How much of each good the buildings this station serves still want, from any station. */
  wants: ResourceAmounts;
  /**
   * How much of each good the station takes beyond its wants, for carts to
   * bring into island storage; trains bring it only what no station wants.
   */
  takesForStorage: ResourceAmounts;
  /**
   * The platform's yard, which carts work with: goods trains set down here,
   * and goods carts brought that are not yet handed to a train. Integration
   * moves goods between it and the platform lots above.
   */
  readonly storage: ResourceAmounts;
}

/** Something a train will pick up or set down at a call. */
export interface CallLoad {
  readonly kind: 'goods' | 'passengers';
  /** The goods carried; null for passengers. */
  readonly resource: ResourceKind | null;
  readonly amount: number;
  /** Where the load is taken to. */
  readonly toStationId: LoopStationId;
  /** For pickups of goods: the platform lot it comes from (see platformLotKey). */
  readonly lotKey: string;
}

export interface TrainCall {
  readonly stationId: LoopStationId;
  readonly pickUps: CallLoad[];
  readonly setDowns: CallLoad[];
}

export interface GoodsAboard {
  readonly resource: ResourceKind;
  amount: number;
  /** Null when its station was removed: it comes off at the next call. */
  toStationId: LoopStationId | null;
}

export interface PassengersAboard {
  toStationId: LoopStationId | null;
  workerIds: WorkerId[];
  count: number;
}

export type LoopTrainActivity =
  | { readonly kind: 'running' }
  | { readonly kind: 'atStation'; readonly stationId: LoopStationId; secondsLeft: number }
  | { readonly kind: 'resting'; readonly stationId: LoopStationId };

/** Why a running train did not move on its latest tick, for the figures. */
export type LoopTrainHoldReason = 'trainAhead' | 'waitingForJunction';

export interface LoopTrainTimeSpent {
  movingSeconds: number;
  atStationSeconds: number;
  waitingSeconds: number;
  restingSeconds: number;
}

export interface LoopTrain {
  readonly id: LoopTrainId;
  /** Behind the locomotive, in order. */
  wagons: WagonKind[];
  /** True once fitted with a steel locomotive (see steelLocomotive); absent for the ordinary engine. */
  hasSteelLocomotive?: boolean;
  trail: TrainTrail;
  /** Track held ahead of trail.tiles[0], in order; no other train may enter it. */
  reservedTiles: TileCoordinate[];
  speedTilesPerSecond: number;
  activity: LoopTrainActivity;
  /** The stations to call at, in order, with what to do there. Empty: nothing to do. */
  plan: TrainCall[];
  goods: GoodsAboard[];
  passengers: PassengersAboard[];
  /** Set while the train stands short of a junction it wants; the longest waiting goes first. */
  waitingSinceTick: number | null;
  holdReason: LoopTrainHoldReason | null;
  odometerTiles: number;
  timeSpent: LoopTrainTimeSpent;
}

/** Running totals behind the railway's figures. */
export interface LoopRailwayTally {
  secondsRunning: number;
  secondsIntoMinute: number;
  goodsDeliveredThisMinute: number;
  goodsDeliveredLastMinute: number;
  passengersSetDownThisMinute: number;
  passengersSetDownLastMinute: number;
  /** Waiting time of everything picked up, summed (unit-seconds), and how many units: their ratio is the average wait. */
  waitSecondsPickedUp: number;
  unitsPickedUp: number;
  /** Goods space offered and goods aboard, summed over time (unit-seconds). */
  goodsSpaceUnitSeconds: number;
  goodsAboardUnitSeconds: number;
  /** Trains entering each tile, keyed by tileKey. */
  passagesByTileKey: Record<string, number>;
  /** Seconds trains stood waiting for each junction, this minute and last. */
  queueSecondsByTileKeyThisMinute: Record<string, number>;
  queueSecondsByTileKeyLastMinute: Record<string, number>;
  /** Seconds trains ran uphill slowly over each tile, this minute and last. */
  climbSecondsByTileKeyThisMinute: Record<string, number>;
  climbSecondsByTileKeyLastMinute: Record<string, number>;
  /** The tick each station last had a train call. */
  lastCallTickByStationId: Record<LoopStationId, number>;
}

/** The once-per-island hand-over of the free first train. */
export interface LoopFirstTrainGrant {
  /** Null if the island had no room for it (it is tried again) or already ran a train. */
  readonly freeTrainId: LoopTrainId | null;
  readonly grantedAtTick: number;
}

/** A train bought (or lifted off track taken up) with no clear place to set it down yet: it comes on at the first gap. */
export interface LoopTrainDelivery {
  /** The train as it will run; its trail is empty until it is set down. */
  readonly train: LoopTrain;
  /** Set down as near here as there is room. */
  readonly nearTile: TileCoordinate | null;
}

export interface LoopRailway {
  readonly islandId: IslandId;
  /** Track in service, keyed by tileKey. */
  track: Record<string, LoopTrackTile>;
  /** Track laid (or being laid) that is not yet part of a closed circuit, keyed by tileKey. */
  dormantTrack: Record<string, DormantTrackTile>;
  stretchesBeingBuilt: Record<TrackStretchId, StretchBeingBuilt>;
  /** Stations on track in service, open for trains. */
  stations: Record<LoopStationId, LoopStation>;
  /** Stations on dormant track: they open when it wakes. */
  closedStations: Record<LoopStationId, LoopStation>;
  trains: Record<LoopTrainId, LoopTrain>;
  /** Trains waiting to be set down, first bought first; they count towards the network's trains. */
  trainsOnTheWay: LoopTrainDelivery[];
  /** Goes up whenever track in service or dormant track changes, so indexes built from it can be kept. */
  trackRevision: number;
  /** Set once, when the island's first loop is finished. */
  firstTrainGrant: LoopFirstTrainGrant | null;
  tally: LoopRailwayTally;
}

export function createEmptyLoopRailway(islandId: IslandId): LoopRailway {
  return {
    islandId,
    track: {},
    dormantTrack: {},
    stretchesBeingBuilt: {},
    stations: {},
    closedStations: {},
    trains: {},
    trainsOnTheWay: [],
    trackRevision: 0,
    firstTrainGrant: null,
    tally: createEmptyTally(),
  };
}

export function createEmptyTally(): LoopRailwayTally {
  return {
    secondsRunning: 0,
    secondsIntoMinute: 0,
    goodsDeliveredThisMinute: 0,
    goodsDeliveredLastMinute: 0,
    passengersSetDownThisMinute: 0,
    passengersSetDownLastMinute: 0,
    waitSecondsPickedUp: 0,
    unitsPickedUp: 0,
    goodsSpaceUnitSeconds: 0,
    goodsAboardUnitSeconds: 0,
    passagesByTileKey: {},
    queueSecondsByTileKeyThisMinute: {},
    queueSecondsByTileKeyLastMinute: {},
    climbSecondsByTileKeyThisMinute: {},
    climbSecondsByTileKeyLastMinute: {},
    lastCallTickByStationId: {},
  };
}
