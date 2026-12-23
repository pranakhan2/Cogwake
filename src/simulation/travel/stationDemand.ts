// What a station needs from the trains, and what should wait on its platform
// for them: the automatic cargo rules of GAME_DESIGN.md section 8, with cart
// reach in place of the old catchment radius.
//
// - A station serves the consumers its carts reach: producers that take a
//   good, and harbours whose ships load it. For food it also serves the
//   cottages whose residents can walk to it. Consumers that a storehouse
//   already serves are left out: by cart, while that storehouse has the good
//   to spare, or for cottages, on foot. Island storage looks after them, so
//   trains need not.
// - Its consumer target for a good is one full store for each consumer it
//   serves (what each consumer wants kept in stock), at most what the
//   platform holds. Trains bring a good to a station only while it is below
//   its target, and never carry away the target's worth.
// - What a station wants brought for trains is what the other stations on
//   its railway are short of, while a goods train runs there. Storehouse
//   carts bring it; trains carry it on (see trains/platformExchange).
// - A station has storehouse access when a storehouse's carts reach it:
//   goods unloaded there can be carried into island storage.

import type { GameData, ResourceKind } from '../../game-data';
import type { GameState } from '../GameState';
import type { TileCoordinate } from '../world/worldState';
import { stockOf, wantOf, type CartPlace } from '../roads/cartPlaces';
import type { CartView } from '../roads/cartReach';
import { hubsInReach } from '../roads/cartService';
import type { TravelGrid } from '../roads/travelGrid';
import { secondsTo, travelReachFrom, type TravelReach } from '../roads/travelSearch';
import { hasGoodsService } from '../trains/trainService';

export function hasStorehouseAccess(view: CartView, station: CartPlace): boolean {
  return hubsInReach(view, station).some((entry) => entry.hub.role === 'storehouse');
}

/** One full store per consumer the station serves, at most what its platform holds. */
export function consumerTargetAt(state: GameState, data: GameData, view: CartView, station: CartPlace, resource: ResourceKind): number {
  const servedByCart = view.places
    .filter((place) => place.id !== station.id && place.islandId === station.islandId && wantOf(place, resource) > 0)
    .filter((place) => place.role === 'workplace' || place.role === 'storehouse')
    .filter((place) => view.tripSeconds(station, place) !== null && !storehouseSupplies(view, place, resource))
    .reduce((total, place) => total + wantOf(place, resource), 0);
  const servedOnFoot = data.resources[resource].isEaten ? cottagesFedOnlyFrom(state, data, view, station).reduce((total, home) => total + pantryOf(state, data, home), 0) : 0;
  return Math.min(servedByCart + servedOnFoot, station.capacityPerResource);
}

/** Fills each station's wants with what the other stations on its railway are short of, while goods trains run there. */
export function fillStationWants(state: GameState, data: GameData, view: CartView): void {
  const stations = view.places.filter((place) => place.role === 'station');
  if (stations.length < 2) {
    return;
  }
  const shortfalls = new Map(stations.map((station) => [station.id, shortfallsAt(state, data, view, station)]));
  for (const station of stations) {
    if (!hasGoodsService(state.railways[station.islandId], data.railway)) {
      continue;
    }
    for (const resource of data.resourceKinds) {
      const wanted = stations
        .filter((other) => other.id !== station.id && other.islandId === station.islandId)
        .reduce((total, other) => total + (shortfalls.get(other.id)?.get(resource) ?? 0), 0);
      if (wanted > 0) {
        station.wants[resource] = Math.min(wanted, station.capacityPerResource);
      }
    }
  }
}

function shortfallsAt(state: GameState, data: GameData, view: CartView, station: CartPlace): Map<ResourceKind, number> {
  const shortfalls = new Map<ResourceKind, number>();
  for (const resource of data.resourceKinds) {
    const short = consumerTargetAt(state, data, view, station, resource) - stockOf(station, resource);
    if (short > 0) {
      shortfalls.set(resource, short);
    }
  }
  return shortfalls;
}

/**
 * True if a storehouse whose carts reach the consumer has the good to spare.
 * A storehouse is stocked only with what producers in its reach make (and a
 * harbour with what its ships bring or load), so one without the good does
 * not look after that want, and trains must.
 */
function storehouseSupplies(view: CartView, place: CartPlace, resource: ResourceKind): boolean {
  return hubsInReach(view, place).some((entry) => entry.hub.role === 'storehouse' && stockOf(entry.hub, resource) > wantOf(entry.hub, resource));
}

function pantryOf(state: GameState, data: GameData, home: CartPlace): number {
  const building = state.buildings[home.id];
  return building === undefined ? 0 : data.buildings[building.kind].storageCapacityPerResource;
}

/** Finished cottages whose residents can walk to the station but to no storehouse. */
function cottagesFedOnlyFrom(state: GameState, data: GameData, view: CartView, station: CartPlace): CartPlace[] {
  const grid = view.grid(station.islandId);
  const fromStation = walkingReachOf(grid, data, station);
  const storehouseReaches = view.hubs
    .filter((hub) => hub.role === 'storehouse' && hub.islandId === station.islandId)
    .map((hub) => walkingReachOf(grid, data, hub));
  return view.places.filter((place) => {
    const building = state.buildings[place.id];
    const isCottage = building !== undefined && building.housing !== null && building.construction === null;
    return (
      isCottage &&
      place.islandId === station.islandId &&
      secondsTo(fromStation, place.tile) !== null &&
      !storehouseReaches.some((reach) => secondsTo(reach, place.tile) !== null)
    );
  });
}

const walkingReachesByGrid = new WeakMap<TravelGrid, Map<string, TravelReach>>();

/**
 * Everywhere a walker gets to from the place within the walking range;
 * remembered for as long as the grid stands (a new grid means the land changed).
 */
export function walkingReachOf(grid: TravelGrid, data: GameData, place: { readonly tile: TileCoordinate }): TravelReach {
  const reaches = walkingReachesByGrid.get(grid) ?? new Map<string, TravelReach>();
  walkingReachesByGrid.set(grid, reaches);
  const pace = data.roads.walkingPace;
  const key = `${place.tile.column},${place.tile.row}/${data.roads.walkingRangeSeconds}/${pace.offRoadTilesPerSecond},${pace.onRoadTilesPerSecond},${pace.offRoadSlopeSpeedFactor}`;
  const known = reaches.get(key);
  if (known !== undefined) {
    return known;
  }
  const reach = travelReachFrom(grid, place.tile, data.roads.walkingPace, data.roads.walkingRangeSeconds);
  reaches.set(key, reach);
  return reach;
}
