// GameState types for track, train lines and sea routes.
//
// Stations are buildings of kind 'station' (see Building); their storage is
// the platform where goods wait. The lines a station serves are found by
// looking for it in each line's `stopStationIds`.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { BuildingId, SeaRouteId, TrackSegmentId, TrainLineId, WorkerId } from '../entityIds';
import type { TileCoordinate, WorldPosition } from '../world/worldState';

/**
 * Track laid between two neighbouring stops of one train line. `tiles` runs
 * from the `fromStationId` tile to the `toStationId` tile inclusive, over land
 * only; consecutive tiles share an edge (no diagonal steps), which is what the
 * straight and curved track art expects.
 */
export interface TrackSegment {
  readonly id: TrackSegmentId;
  readonly trainLineId: TrainLineId;
  readonly fromStationId: BuildingId;
  readonly toStationId: BuildingId;
  readonly tiles: readonly TileCoordinate[];
}

/** Goods aboard a train, bound for one stop of its line. */
export interface CargoLoad {
  readonly resource: ResourceKind;
  amount: number;
  readonly destinationStationId: BuildingId;
}

export type TrainTravelDirection = 'towardsLastStop' | 'towardsFirstStop';

export interface Train {
  /**
   * How far along the line's route the train is, in tiles, measured from the
   * first stop. The route is the line's track segments joined in order.
   */
  distanceAlongRouteTiles: number;
  travelDirection: TrainTravelDirection;
  /** Set while the train stands at a stop loading and unloading; null while moving. */
  stoppedAt: { readonly stationId: BuildingId; secondsUntilDeparture: number } | null;
  cargo: CargoLoad[];
  /** Workers aboard; each has activity 'ridingTrain'. */
  passengerWorkerIds: WorkerId[];
  /** Map position as of the latest tick, derived from `distanceAlongRouteTiles`. */
  position: WorldPosition;
  /** Map position one tick earlier, for smooth drawing between ticks. */
  previousPosition: WorldPosition;
}

/** A line of stations served by one train that shuttles from end to end. */
export interface TrainLine {
  readonly id: TrainLineId;
  /** In route order. At least two stops; a station appears at most once. */
  stopStationIds: BuildingId[];
  /** `trackSegmentIds[i]` joins `stopStationIds[i]` and `stopStationIds[i + 1]`. */
  trackSegmentIds: TrackSegmentId[];
  train: Train;
}

/**
 * The two directions of a sea route. Outbound runs from the harbour the
 * player dragged from (the origin) to the other (the destination).
 */
export type SeaRouteDirection = 'outbound' | 'return';

export interface Ship {
  /** How far along the water path the ship is, in tiles, measured from its origin end. */
  distanceAlongPathTiles: number;
  travelDirection: SeaRouteDirection;
  /** Set while the ship is docked loading and unloading; null while at sea. */
  dockedAt: { readonly harbourId: BuildingId; secondsUntilDeparture: number } | null;
  /** Everything in the hold is bound for the harbour the ship is sailing towards. */
  cargo: ResourceAmounts;
  /** Map position as of the latest tick, derived from `distanceAlongPathTiles`. */
  position: WorldPosition;
  /** Map position one tick earlier, for smooth drawing between ticks. */
  previousPosition: WorldPosition;
}

export interface SeaRoute {
  readonly id: SeaRouteId;
  readonly originHarbourId: BuildingId;
  readonly destinationHarbourId: BuildingId;
  /**
   * Ocean tiles from the one beside the origin harbour to the one beside the
   * destination harbour inclusive; consecutive tiles are neighbours.
   */
  readonly waterPath: readonly TileCoordinate[];
  /** Which goods the ship loads when leaving in each direction, chosen by the player. */
  manifests: Record<SeaRouteDirection, ResourceKind[]>;
  ship: Ship;
}
