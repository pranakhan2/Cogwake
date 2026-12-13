// Plans a worker's trip between two places on their island, by time: on foot
// when the destination is within the walking range (walkingRangeSeconds),
// otherwise walk to a station, ride the island's railway, and walk on from
// the station where they get off. Walking follows the travel grid, so roads
// make walks quicker and slopes slower. Each walking leg must be within the
// walking range; a train takes the worker all the way, never changing.
//
// The railway chooses the stations (passengerJourneyBetween): the pair
// quickest in all, counting the walks, the expected wait for a train and the
// ride, so workers are picked up near their cottages. A ride needs a
// passenger train on the island. The estimate leaves the wait out, so
// workplaces rank by distance rather than by where trains happen to be.
// Job assignment uses the planner to judge which workplaces are reachable
// and how near they are. Commuting plans every trip afresh at departure, so
// new track, roads or trains are used from the next trip on.

import type { GameData } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { passengerJourneyBetween, routeTablesOf, secondsBetweenStations, type LoopRailway, type LoopStationId, type StationChoice } from '../loopRailway';
import type { CartPlace } from '../roads/cartPlaces';
import { reversedPath, totalSeconds, type TimedPath } from '../roads/timedPath';
import type { TravelGrid } from '../roads/travelGrid';
import { pathTo, quickestPath, type TravelReach } from '../roads/travelSearch';
import { walkingReachOf } from '../travel/stationDemand';
import { travelGridOf } from '../travel/travelNetwork';
import { transportPlacesOf } from '../travel/transportPlaces';
import type { TileCoordinate } from '../world/worldState';
import type { WorkSite } from './workplaces';
import type { Journey } from './workerState';

export type JourneyPurpose = Journey['purpose'];

export interface PlannedJourney {
  readonly journey: Journey;
  /** How long the trip should take, not counting the wait for a train. Ranks workplaces by nearness. */
  readonly estimatedSeconds: number;
}

/** Plans journeys against one moment of the world; create a new planner each tick rather than keeping one. */
export class JourneyPlanner {
  private readonly state: GameState;
  private readonly data: GameData;
  private places: readonly CartPlace[] | null = null;
  private readonly gridByIsland = new Map<IslandId, TravelGrid>();

  constructor(state: GameState, data: GameData) {
    this.state = state;
    this.data = data;
  }

  /** The quickest ordinary route from `from` to `destination`, or null if there is none. */
  plan(islandId: IslandId, from: TileCoordinate, purpose: JourneyPurpose, destination: WorkSite): PlannedJourney | null {
    const walk = pathTo(this.walkingReach(islandId, from), destination.tile);
    if (walk !== null) {
      return { journey: journeyOf(purpose, destination, [{ kind: 'walk', path: walk }]), estimatedSeconds: totalSeconds(walk) };
    }
    return this.planByTrain(islandId, from, purpose, destination);
  }

  /** A walk of any length: only for getting a worker home when no ordinary route is left. */
  planLongWalk(islandId: IslandId, from: TileCoordinate, purpose: JourneyPurpose, destination: WorkSite): PlannedJourney | null {
    const walk = quickestPath(this.grid(islandId), from, destination.tile, this.data.roads.walkingPace);
    return walk === null ? null : { journey: journeyOf(purpose, destination, [{ kind: 'walk', path: walk }]), estimatedSeconds: totalSeconds(walk) };
  }

  private planByTrain(islandId: IslandId, from: TileCoordinate, purpose: JourneyPurpose, destination: WorkSite): PlannedJourney | null {
    const railway = this.state.railways[islandId];
    if (railway === undefined || Object.keys(railway.stations).length < 2) {
      return null;
    }
    const boardable = stationsWithWalks(railway, this.walkingReach(islandId, from));
    const alightable = stationsWithWalks(railway, this.walkingReach(islandId, destination.tile));
    const choice = passengerJourneyBetween(railway, boardable, alightable, this.data.railway);
    if (!choice.found) {
      return null;
    }
    const { boardAtStationId, alightAtStationId, rideSeconds } = choice.journey;
    const journey = journeyOf(purpose, destination, [
      { kind: 'walk', path: choice.walkToStation },
      { kind: 'ride', islandId, boardingStationId: boardAtStationId, alightingStationId: alightAtStationId },
      { kind: 'walk', path: reversedPath(choice.walkFromStation) },
    ]);
    return { journey, estimatedSeconds: totalSeconds(choice.walkToStation) + rideSeconds + totalSeconds(choice.walkFromStation) };
  }

  private walkingReach(islandId: IslandId, from: TileCoordinate): TravelReach {
    return walkingReachOf(this.grid(islandId), this.data, { tile: from });
  }

  private grid(islandId: IslandId): TravelGrid {
    const known = this.gridByIsland.get(islandId);
    if (known !== undefined) {
      return known;
    }
    this.places = this.places ?? transportPlacesOf(this.state, this.data);
    const grid = travelGridOf(this.state, this.data, islandId, this.places);
    this.gridByIsland.set(islandId, grid);
    return grid;
  }
}

function journeyOf(purpose: JourneyPurpose, destination: WorkSite, legs: Journey['legs']): Journey {
  return { purpose, destinationId: destination.id, legs, currentLegIndex: 0 };
}

/** Stations the reach's walker gets to, with the walk from the reach's start to each. */
function stationsWithWalks(railway: LoopRailway, reach: TravelReach): StationChoice<TimedPath>[] {
  return Object.values(railway.stations).flatMap((station) => {
    const walk = pathTo(reach, station.tile);
    const distance = Math.hypot(station.tile.column - reach.start.column, station.tile.row - reach.start.row);
    return walk === null ? [] : [{ station, distance, walkSeconds: totalSeconds(walk), walk }];
  });
}

/** Seconds a train takes from one station to the other on the railway as it is; null if it could not. */
export function rideSecondsBetween(railway: LoopRailway, fromStationId: LoopStationId, toStationId: LoopStationId, data: GameData): number | null {
  const seconds = secondsBetweenStations(routeTablesOf(railway, data.railway), fromStationId, toStationId);
  return Number.isFinite(seconds) ? seconds : null;
}
