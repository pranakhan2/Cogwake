// GameState types for workers: who they are, where they are and what they are doing.

import type { BuildingId, IslandId, TrainLineId, WorkerId } from '../entityIds';
import type { TileCoordinate, WorldPosition } from '../world/worldState';

export type JourneyLeg =
  /**
   * Walk tile by tile. `path` runs from the starting tile to the destination
   * tile inclusive; consecutive tiles are neighbours.
   */
  | { readonly kind: 'walk'; readonly path: readonly TileCoordinate[] }
  /** Wait at the boarding station, ride the line's train, get off at the alighting station. */
  | {
      readonly kind: 'ride';
      readonly trainLineId: TrainLineId;
      readonly boardingStationId: BuildingId;
      readonly alightingStationId: BuildingId;
    };

/** A planned trip from home to work or back, as a sequence of walking and riding legs. */
export interface Journey {
  readonly purpose: 'toWork' | 'toHome';
  readonly destinationBuildingId: BuildingId;
  readonly legs: readonly JourneyLeg[];
  /** Index into `legs` of the leg under way. */
  currentLegIndex: number;
}

/**
 * What a worker is doing. Systems must tolerate a journey whose destination
 * building has been demolished meanwhile: the commuting system turns such a
 * worker idle at the end of the current leg.
 */
export type WorkerActivity =
  /** Resting at home. Unemployed workers stay here, with the rest long since over. */
  | { readonly kind: 'atHome'; restSecondsRemaining: number }
  /** On site at the workplace; counts towards its filled posts. */
  | { readonly kind: 'atWork'; shiftSecondsRemaining: number }
  /** On a walking leg; `distanceAlongLegTiles` is how far along the leg's path they are. */
  | { readonly kind: 'walking'; readonly journey: Journey; distanceAlongLegTiles: number }
  /** Standing at the boarding station of the current ride leg. */
  | { readonly kind: 'waitingForTrain'; readonly journey: Journey }
  /** Aboard the train of the current ride leg; drawn inside the train, not on the map. */
  | { readonly kind: 'ridingTrain'; readonly journey: Journey }
  /**
   * Standing at `position` with nothing planned, for example because their
   * workplace was demolished. The commuting system sends idle workers home.
   */
  | { readonly kind: 'idle' };

export interface Worker {
  readonly id: WorkerId;
  readonly homeId: BuildingId;
  /** Null while unemployed; the job assignment system fills it. */
  workplaceId: BuildingId | null;
  /** Workers never leave their home island: ships carry goods only. */
  readonly islandId: IslandId;
  activity: WorkerActivity;
  /** Where the worker is as of the latest tick. */
  position: WorldPosition;
  /**
   * Where the worker was one tick earlier. The presentation draws the worker
   * at the blend of the two by the Simulation's `tickProgress`.
   */
  previousPosition: WorldPosition;
  /**
   * True while a newly arrived settler walks from where they landed to their
   * new home; absent once they have got there (and for every other worker).
   */
  isSettlingIn?: boolean;
}
