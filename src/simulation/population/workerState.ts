// GameState types for workers: who they are, where they are and what they are doing.

import type { BuildingId, IslandId, WorkerId, WorkplaceId } from '../entityIds';
import type { RailwayStationId } from '../railway/railwayState';
import type { TimedPath } from '../roads/timedPath';
import type { WorldPosition } from '../world/worldState';

export type JourneyLeg =
  /**
   * Walk tile by tile over the travel grid: faster on roads, slower up
   * slopes off-road. `path` gives the time each tile is reached.
   */
  | { readonly kind: 'walk'; readonly path: TimedPath }
  /** Wait at the boarding station, ride a train of the island's railway, get off at the alighting station. */
  | {
      readonly kind: 'ride';
      readonly islandId: IslandId;
      readonly boardingStationId: RailwayStationId;
      readonly alightingStationId: RailwayStationId;
    };

/** A planned trip from home to work or back, as a sequence of walking and riding legs. */
export interface Journey {
  readonly purpose: 'toWork' | 'toHome';
  /** The home, workplace, or works being built that the journey ends at. */
  readonly destinationId: WorkplaceId;
  readonly legs: readonly JourneyLeg[];
  /** Index into `legs` of the leg under way. */
  currentLegIndex: number;
}

/**
 * What a worker is doing. Systems must tolerate a journey whose destination
 * has gone meanwhile: the commuting system turns such a worker idle at the
 * end of the current leg.
 */
export type WorkerActivity =
  /** Resting at home. Unemployed workers stay here, with the rest long since over. */
  | { readonly kind: 'atHome'; restSecondsRemaining: number }
  /** On site at the workplace or works; counts towards its filled posts or its crew at work. */
  | { readonly kind: 'atWork'; shiftSecondsRemaining: number }
  /** On a walking leg; `secondsAlongLeg` is how long they have been walking it. */
  | { readonly kind: 'walking'; readonly journey: Journey; secondsAlongLeg: number }
  /** Standing at the boarding station of the current ride leg. */
  | { readonly kind: 'waitingForTrain'; readonly journey: Journey }
  /** Aboard a train for the current ride leg; drawn inside the train, not on the map. */
  | { readonly kind: 'ridingTrain'; readonly journey: Journey }
  /**
   * Standing at `position` with nothing planned, for example because their
   * workplace was demolished. The commuting system sends idle workers home.
   */
  | { readonly kind: 'idle' };

export interface Worker {
  readonly id: WorkerId;
  readonly homeId: BuildingId;
  /** Null while unemployed; the job assignment system fills it with a building, or works the worker builds. */
  workplaceId: WorkplaceId | null;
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
