// The entire world as plain, serialisable data: no classes, no functions, no
// cycles. Entities refer to one another by id. Saving is JSON.stringify.
//
// The concept types live beside the code that works on them and are
// re-exported here, so the rest of the game can import everything from
// this one file.

import type { ResourceAmounts } from '../game-data';
import type { Building } from './economy/buildingState';
import type { BuildingId, IslandId, SeaRouteId, TrackSegmentId, TrainLineId, WorkerId } from './entityIds';
import type { Worker } from './population/workerState';
import type { ProgressionState } from './progression/progressionState';
import type { SeaRoute, TrackSegment, TrainLine } from './transport/transportState';
import type { Island, TileMap } from './world/worldState';

export type * from './economy/buildingState';
export type * from './entityIds';
export type * from './population/workerState';
export type * from './progression/progressionState';
export type * from './transport/transportState';
export type * from './world/worldState';

/** Running totals the milestones measure. */
export interface Statistics {
  /**
   * Goods brought into depots and harbours by collection, trains and ships
   * since the game began. Construction refunds and the starting stock do not count.
   */
  resourcesDeliveredToStorehouses: ResourceAmounts;
  /** Units of goods unloaded by trains at their destination stop. */
  cargoUnitsDeliveredByTrain: number;
}

export interface GameState {
  /** The seed the world was generated from. */
  readonly seed: number;
  /** Ticks run since the game began. */
  tick: number;
  /** The number in the next id `issueEntityId` hands out. */
  nextEntityNumber: number;
  /**
   * State of the seeded random number generator that systems may draw from
   * during play (see world/SeededRandom). Never use Math.random.
   */
  randomState: number;
  readonly map: TileMap;
  readonly islands: Record<IslandId, Island>;
  readonly buildings: Record<BuildingId, Building>;
  readonly workers: Record<WorkerId, Worker>;
  readonly trackSegments: Record<TrackSegmentId, TrackSegment>;
  readonly trainLines: Record<TrainLineId, TrainLine>;
  readonly seaRoutes: Record<SeaRouteId, SeaRoute>;
  readonly progression: ProgressionState;
  readonly statistics: Statistics;
}
