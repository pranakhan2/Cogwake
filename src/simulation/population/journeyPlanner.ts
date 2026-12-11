// Plans a worker's trip between two places on their island, by time: on foot
// when the destination is within the walking range (walkingRangeSeconds),
// otherwise walk to a station, ride the island's railway, and walk on from
// the station where they get off. Walking follows the travel grid, so roads
// make walks quicker and slopes slower. Each walking leg must be within the
// walking range; workers ride one train, never changing.
//
// A ride is priced as a train runs it (travelBetweenStations), not counting
// the wait, and is possible only if some train carrying passengers calls at
// both stations. Job assignment uses the planner to judge which workplaces
// are reachable and how near they are. Commuting plans every trip afresh at
// departure, so new track, roads or trains are used from the next trip on.

import type { GameData } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { allTrackTiles } from '../railway/railwayLayout';
import { referenceTrainForTiming } from '../railway/railwayQueries';
import type { Railway, RailwayStation, RailwayStationId } from '../railway/railwayState';
import { travelBetweenStations } from '../railway/stationTravel';
import { tileKey } from '../railway/tileSteps';
import type { CartPlace } from '../roads/cartPlaces';
import { reversedPath, totalSeconds, type TimedPath } from '../roads/timedPath';
import type { TravelGrid } from '../roads/travelGrid';
import { pathTo, quickestPath, type TravelReach } from '../roads/travelSearch';
import { passengerTrainsBetween } from '../trains/trainService';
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
    if (railway === undefined || Object.keys(railway.trains).length === 0) {
      return null;
    }
    const fromStart = this.walkingReach(islandId, from);
    const fromDestination = this.walkingReach(islandId, destination.tile);
    const boardable = stationsWithWalks(railway, fromStart);
    const alightable = stationsWithWalks(railway, fromDestination);
    let quickest: PlannedJourney | null = null;
    for (const boarding of boardable) {
      for (const alighting of alightable) {
        const rideSeconds = boarding.station.id === alighting.station.id ? null : this.rideSeconds(railway, boarding.station.id, alighting.station.id);
        if (rideSeconds === null) {
          continue;
        }
        const estimatedSeconds = totalSeconds(boarding.walk) + rideSeconds + totalSeconds(alighting.walk);
        if (quickest === null || estimatedSeconds < quickest.estimatedSeconds) {
          const journey = journeyOf(purpose, destination, [
            { kind: 'walk', path: boarding.walk },
            { kind: 'ride', islandId, boardingStationId: boarding.station.id, alightingStationId: alighting.station.id },
            { kind: 'walk', path: reversedPath(alighting.walk) },
          ]);
          quickest = { journey, estimatedSeconds };
        }
      }
    }
    return quickest;
  }

  /** Running time between the stations for a passenger train calling at both; null if none does. */
  private rideSeconds(railway: Railway, fromStationId: RailwayStationId, toStationId: RailwayStationId): number | null {
    if (passengerTrainsBetween(railway, fromStationId, toStationId, this.data.railway).length === 0) {
      return null;
    }
    return rideSecondsBetween(railway, fromStationId, toStationId, this.data);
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
function stationsWithWalks(railway: Railway, reach: TravelReach): { readonly station: RailwayStation; readonly walk: TimedPath }[] {
  return Object.values(railway.stations)
    .map((station) => ({ station, walk: pathTo(reach, station.tile) }))
    .filter((entry): entry is { station: RailwayStation; walk: TimedPath } => entry.walk !== null);
}

const rideTimesByRailway = new WeakMap<Railway, { key: string; secondsByPair: Map<string, number | null> }>();

/**
 * Seconds a reference train takes from one station to the other, remembered
 * for as long as the railway's track, stations and direction stay the same.
 */
export function rideSecondsBetween(railway: Railway, fromStationId: RailwayStationId, toStationId: RailwayStationId, data: GameData): number | null {
  const key = railwayShapeKey(railway);
  const known = rideTimesByRailway.get(railway);
  const remembered = known !== undefined && known.key === key ? known : { key, secondsByPair: new Map<string, number | null>() };
  rideTimesByRailway.set(railway, remembered);
  const pair = `${fromStationId}>${toStationId}`;
  if (!remembered.secondsByPair.has(pair)) {
    const travel = travelBetweenStations(railway, fromStationId, toStationId, referenceTrainForTiming(data.railway), data.railway);
    remembered.secondsByPair.set(pair, travel?.seconds ?? null);
  }
  return remembered.secondsByPair.get(pair) ?? null;
}

function railwayShapeKey(railway: Railway): string {
  const track = allTrackTiles(railway).map((trackTile) => tileKey(trackTile.tile)).join(';');
  const stations = Object.values(railway.stations).map((station) => `${station.id}@${tileKey(station.tile)}`).join(';');
  return `${railway.mainLine.isLoop}|${railway.mainLineDirection}|${track}|${stations}`;
}
