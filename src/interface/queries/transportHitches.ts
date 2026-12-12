// Likely hitches in how goods move, as plain data: a producer holding a
// cart load that no cart reaches, or whose goods have nowhere to go, or
// whose fetching hub has every cart standing idle; a station nothing
// reaches by cart, one no train calls at, a full platform. The debug
// window's logistics tab words them for a tester, and the goal card falls
// back on them when the goal has stopped moving (see stuckGoalAdvice).
// Carts set out only for a full load, so less output waiting is normal, and
// goods a storehouse will fetch by long haul are on their way, not stuck.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import {
  hubsInReach,
  placesServedBy,
  serviceOf,
  stationHasTrainService,
  type Cart,
  type CartPlace,
  type CartView,
  type GameState,
  type IslandId,
  type RailwayStation,
} from '../../simulation';

export type CartHitch =
  | { readonly kind: 'producerUnreachable'; readonly islandId: IslandId; readonly producerId: string; readonly resources: readonly ResourceKind[] }
  | { readonly kind: 'outputWithNowhereToGo'; readonly islandId: IslandId; readonly producerId: string; readonly resource: ResourceKind }
  | { readonly kind: 'cartsIdleWhileGoodsWait'; readonly islandId: IslandId; readonly producerId: string; readonly hubId: string; readonly resource: ResourceKind };

export type StationHitch =
  | { readonly kind: 'stationUnreachable'; readonly islandId: IslandId; readonly stationId: string }
  | { readonly kind: 'stationWithoutTrains'; readonly islandId: IslandId; readonly stationId: string }
  | { readonly kind: 'platformFull'; readonly islandId: IslandId; readonly stationId: string; readonly resources: readonly ResourceKind[] };

/** Platform stock this close to the capacity counts as full (cargo amounts can be fractional). */
const fullnessTolerance = 1e-6;

/** Producers holding at least a cart load of something that is not being fetched, and why. */
export function cartHitches(state: GameState, data: GameData, view: CartView): CartHitch[] {
  const idleHubIds = hubsWithEveryCartIdle(state);
  const hitches: CartHitch[] = [];
  for (const producer of view.places.filter((place) => place.role === 'workplace')) {
    const waiting = fullLoadsHeldAt(producer, data.roads.carts.loadUnits);
    if (waiting.length === 0) {
      continue;
    }
    const service = serviceOf(view, state.carts, producer);
    const stranded = waiting.filter((resource) => (service.longHauledBy[resource] ?? null) === null);
    if (hubsInReach(view, producer).length === 0) {
      if (stranded.length > 0) {
        hitches.push({ kind: 'producerUnreachable', islandId: producer.islandId, producerId: producer.id, resources: stranded });
      }
      continue;
    }
    for (const resource of stranded) {
      const fetcher = service.collectedBy[resource] ?? null;
      if (fetcher === null) {
        hitches.push({ kind: 'outputWithNowhereToGo', islandId: producer.islandId, producerId: producer.id, resource });
      } else if (idleHubIds.has(fetcher.hub.id)) {
        hitches.push({ kind: 'cartsIdleWhileGoodsWait', islandId: producer.islandId, producerId: producer.id, hubId: fetcher.hub.id, resource });
      }
    }
  }
  return hitches;
}

/** Stations nothing reaches by cart, that no train calls at, or whose platform is full of something. */
export function stationHitches(state: GameState, data: GameData, view: CartView): StationHitch[] {
  return Object.values(state.railways ?? {}).flatMap((railway) =>
    Object.values(railway.stations).flatMap((station): StationHitch[] => {
      const hitches: StationHitch[] = [];
      const about = { islandId: railway.islandId, stationId: station.id };
      if (!isReachedByCart(view, station)) {
        hitches.push({ kind: 'stationUnreachable', ...about });
      }
      if (!stationHasTrainService(railway, station.id)) {
        hitches.push({ kind: 'stationWithoutTrains', ...about });
      }
      const full = fullResources(station, data);
      if (full.length > 0) {
        hitches.push({ kind: 'platformFull', ...about, resources: full });
      }
      return hitches;
    }),
  );
}

/** The goods a producer offers that it is holding now. */
export function outputHeldAt(place: CartPlace): ResourceAmounts {
  const held: ResourceAmounts = {};
  for (const resource of place.offers) {
    const amount = place.storage[resource] ?? 0;
    if (amount > 0) {
      held[resource] = amount;
    }
  }
  return held;
}

/** A cart is idle when it stands at home with no job; anything else is busy. */
export function isCartIdle(cart: Cart): boolean {
  return cart.job === null && cart.leg === null;
}

/** A station is reached when its carts reach a producer or storehouse, or a storehouse's carts reach it. */
function isReachedByCart(view: CartView, station: RailwayStation): boolean {
  const place = view.placeById.get(station.id);
  if (place === undefined) {
    return false;
  }
  const reaches = placesServedBy(view, place).some((entry) => entry.place.role === 'workplace' || entry.place.role === 'storehouse');
  return reaches || hubsInReach(view, place).some((entry) => entry.hub.role === 'storehouse');
}

function fullResources(station: RailwayStation, data: GameData): ResourceKind[] {
  const capacity = data.railway.stationPlatformCapacityPerResource;
  return (Object.entries(station.storage) as Array<[ResourceKind, number]>)
    .filter(([, amount]) => amount >= capacity - fullnessTolerance)
    .map(([resource]) => resource);
}

/** Hubs that have carts and none of them doing anything. */
function hubsWithEveryCartIdle(state: GameState): Set<string> {
  const cartsByHub = new Map<string, boolean[]>();
  for (const cart of Object.values(state.carts?.carts ?? {})) {
    cartsByHub.set(cart.homePlaceId, [...(cartsByHub.get(cart.homePlaceId) ?? []), isCartIdle(cart)]);
  }
  return new Set([...cartsByHub].filter(([, idle]) => idle.every(Boolean)).map(([hubId]) => hubId));
}

/** The goods a producer makes of which it holds at least a cart load. */
function fullLoadsHeldAt(producer: CartPlace, cartLoadUnits: number): ResourceKind[] {
  return (Object.entries(outputHeldAt(producer)) as Array<[ResourceKind, number]>)
    .filter(([, amount]) => amount >= cartLoadUnits)
    .map(([resource]) => resource);
}
