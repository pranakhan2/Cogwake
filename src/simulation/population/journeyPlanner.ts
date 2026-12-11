// Plans a worker's trip between two places on their island: on foot when the
// destination is within walking range, otherwise walk to a station, ride one
// train line, and walk on from the station where they get off. Each walking
// leg must be within walking range; workers do not change trains.
//
// Job assignment uses the planner to judge which workplaces are reachable and
// how near they are. Commuting plans every trip afresh at departure, so a
// newly laid line is used from the next trip on and a removed one is avoided.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isComplete } from '../economy/constructionSites';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { trackDistanceBetweenStopsTiles, trainLinesStoppingAt } from '../transport/transportQueries';
import type { TrainLine } from '../transport/transportState';
import type { TileCoordinate } from '../world/worldState';
import { reversedPath, walkingPathTo, walkingReachFrom, type WalkingPath, type WalkingReach } from './walkingPaths';
import type { Journey } from './workerState';

export type JourneyPurpose = Journey['purpose'];

export interface PlannedJourney {
  readonly journey: Journey;
  /** How long the trip should take, not counting the wait for a train. Ranks workplaces by nearness. */
  readonly estimatedSeconds: number;
}

/** One way to make a trip by train, before it is turned into a Journey. */
interface TrainRoute {
  readonly pathToBoardingStation: WalkingPath;
  readonly trainLine: TrainLine;
  readonly boardingStation: Building;
  readonly alightingStation: Building;
  readonly rideDistanceTiles: number;
  readonly pathFromAlightingStation: WalkingPath;
}

/**
 * Plans journeys against one moment of the world. Searches on foot are
 * remembered, so create a new planner each tick rather than keeping one.
 */
export class JourneyPlanner {
  private readonly state: GameState;
  private readonly data: GameData;
  private readonly rememberedReaches = new Map<string, WalkingReach>();

  constructor(state: GameState, data: GameData) {
    this.state = state;
    this.data = data;
  }

  /** The quickest ordinary route from `from` to `destination`, or null if there is none. */
  plan(
    islandId: IslandId,
    from: TileCoordinate,
    purpose: JourneyPurpose,
    destination: Building,
  ): PlannedJourney | null {
    return (
      this.planOnFoot(islandId, from, purpose, destination, this.data.workers.walkingRangeTiles) ??
      this.planByTrain(islandId, from, purpose, destination)
    );
  }

  /**
   * A walk of any length. Only for getting a worker home when no ordinary
   * route is left, for example because the line they came by was removed.
   */
  planLongWalk(
    islandId: IslandId,
    from: TileCoordinate,
    purpose: JourneyPurpose,
    destination: Building,
  ): PlannedJourney | null {
    return this.planOnFoot(islandId, from, purpose, destination, Number.POSITIVE_INFINITY);
  }

  private planOnFoot(
    islandId: IslandId,
    from: TileCoordinate,
    purpose: JourneyPurpose,
    destination: Building,
    maximumDistanceTiles: number,
  ): PlannedJourney | null {
    const path = walkingPathTo(this.reachFrom(islandId, from, maximumDistanceTiles), destination.tile);
    if (path === null) {
      return null;
    }
    const journey: Journey = {
      purpose,
      destinationBuildingId: destination.id,
      legs: [{ kind: 'walk', path: path.tiles }],
      currentLegIndex: 0,
    };
    return { journey, estimatedSeconds: this.walkingSeconds(path) };
  }

  private planByTrain(
    islandId: IslandId,
    from: TileCoordinate,
    purpose: JourneyPurpose,
    destination: Building,
  ): PlannedJourney | null {
    let quickest: PlannedJourney | null = null;
    for (const route of this.trainRoutes(islandId, from, destination)) {
      const estimatedSeconds = this.estimatedSecondsByTrain(route);
      if (quickest === null || estimatedSeconds < quickest.estimatedSeconds) {
        quickest = { journey: journeyByTrain(route, purpose, destination), estimatedSeconds };
      }
    }
    return quickest;
  }

  /**
   * Every combination of a station within walking range of `from`, a line
   * stopping there, and another stop of that line within walking range of
   * the destination.
   */
  private trainRoutes(islandId: IslandId, from: TileCoordinate, destination: Building): TrainRoute[] {
    const walkingRangeTiles = this.data.workers.walkingRangeTiles;
    const reachFromStart = this.reachFrom(islandId, from, walkingRangeTiles);
    const reachFromDestination = this.reachFrom(islandId, destination.tile, walkingRangeTiles);
    const routes: TrainRoute[] = [];
    for (const boardingStation of this.stationsOnIsland(islandId)) {
      const pathToBoardingStation = walkingPathTo(reachFromStart, boardingStation.tile);
      if (pathToBoardingStation === null) {
        continue;
      }
      for (const trainLine of trainLinesStoppingAt(this.state, boardingStation.id)) {
        for (const alightingStation of this.otherStopsOf(trainLine, boardingStation)) {
          // Walking is the same either way, so the way back from the destination serves.
          const pathBackToStation = walkingPathTo(reachFromDestination, alightingStation.tile);
          if (pathBackToStation === null) {
            continue;
          }
          routes.push({
            pathToBoardingStation,
            trainLine,
            boardingStation,
            alightingStation,
            rideDistanceTiles: this.rideDistanceTiles(trainLine, boardingStation, alightingStation),
            pathFromAlightingStation: reversedPath(pathBackToStation),
          });
        }
      }
    }
    return routes;
  }

  private estimatedSecondsByTrain(route: TrainRoute): number {
    const ridingSeconds = route.rideDistanceTiles / this.data.vehicles.train.speedTilesPerSecond;
    const walkingSeconds =
      this.walkingSeconds(route.pathToBoardingStation) + this.walkingSeconds(route.pathFromAlightingStation);
    return walkingSeconds + ridingSeconds;
  }

  /** Along the track where it is known; as the crow flies otherwise. */
  private rideDistanceTiles(trainLine: TrainLine, boardingStation: Building, alightingStation: Building): number {
    return (
      trackDistanceBetweenStopsTiles(this.state, trainLine, boardingStation.id, alightingStation.id) ??
      Math.hypot(
        alightingStation.tile.column - boardingStation.tile.column,
        alightingStation.tile.row - boardingStation.tile.row,
      )
    );
  }

  private walkingSeconds(path: WalkingPath): number {
    return path.lengthTiles / this.data.workers.walkingSpeedTilesPerSecond;
  }

  private stationsOnIsland(islandId: IslandId): Building[] {
    return Object.values(this.state.buildings).filter(
      (building) => building.kind === 'station' && building.islandId === islandId && isComplete(building),
    );
  }

  private otherStopsOf(trainLine: TrainLine, boardingStation: Building): Building[] {
    return trainLine.stopStationIds
      .filter((stationId) => stationId !== boardingStation.id)
      .map((stationId) => this.state.buildings[stationId])
      .filter((station): station is Building => station !== undefined);
  }

  private reachFrom(islandId: IslandId, start: TileCoordinate, maximumDistanceTiles: number): WalkingReach {
    const key = `${islandId}/${start.column},${start.row}/${maximumDistanceTiles}`;
    const remembered = this.rememberedReaches.get(key);
    if (remembered !== undefined) {
      return remembered;
    }
    const reach = walkingReachFrom(this.state, islandId, start, maximumDistanceTiles);
    this.rememberedReaches.set(key, reach);
    return reach;
  }
}

function journeyByTrain(route: TrainRoute, purpose: JourneyPurpose, destination: Building): Journey {
  return {
    purpose,
    destinationBuildingId: destination.id,
    legs: [
      { kind: 'walk', path: route.pathToBoardingStation.tiles },
      {
        kind: 'ride',
        trainLineId: route.trainLine.id,
        boardingStationId: route.boardingStation.id,
        alightingStationId: route.alightingStation.id,
      },
      { kind: 'walk', path: route.pathFromAlightingStation.tiles },
    ],
    currentLegIndex: 0,
  };
}
