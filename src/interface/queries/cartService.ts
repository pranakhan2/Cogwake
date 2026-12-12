// Hand-cart service as the inspection panel and the goal guidance describe
// it, answered with the simulation's own cart rules: which storehouses and
// stations reach a building and how long the trip takes, whether anything
// will fetch a producer's goods (in range, or by a slow long haul from the
// nearest storehouse when nothing in range takes them), and what a hub's
// carts serve.

import type { GameData } from '../../game-data';
import { cartServiceOf, isUnderConstruction, nearestStorehouseByCart, placesServedByHub, type Building, type GameState, type HubInReach } from '../../simulation';

/** Hubs whose carts reach the place (a building or a station), quickest first; empty if none does. */
export function hubsServing(state: GameState, data: GameData, placeId: string): readonly HubInReach[] {
  return cartServiceOf(state, data, placeId)?.hubsInReach ?? [];
}

/**
 * The hubs that would take a producer's goods away, quickest first: a
 * storehouse in reach, or a station in reach that a train calls at. Goods
 * wait at a station only for a train, so one with no train fetches nothing.
 */
export function collectingHubs(state: GameState, data: GameData, producer: Building): HubInReach[] {
  return hubsServing(state, data, producer.id).filter((entry) => entry.hub.role === 'storehouse' || entry.hub.hasTrainService);
}

export function isCollected(state: GameState, data: GameData, producer: Building): boolean {
  return collectingHubs(state, data, producer).length > 0;
}

/**
 * The storehouse that brings a producer's goods in by long haul, beyond the
 * usual cart range, because no hub in range takes them; null if the goods
 * are collected in range, or if no storehouse can take them at all.
 */
export function longHaulerOf(state: GameState, data: GameData, producer: Building): HubInReach | null {
  if (isCollected(state, data, producer)) {
    return null;
  }
  if (isUnderConstruction(producer)) {
    // Not making anything yet: the storehouse that will long-haul its goods once it is finished.
    return nearestStorehouseByCart(state, data, producer.id);
  }
  const hauledBy = cartServiceOf(state, data, producer.id)?.longHauledBy ?? {};
  return Object.values(hauledBy).find((entry): entry is HubInReach => entry !== null && entry !== undefined) ?? null;
}

export function isLongHauled(state: GameState, data: GameData, producer: Building): boolean {
  return longHaulerOf(state, data, producer) !== null;
}

export function storehousesServing(state: GameState, data: GameData, placeId: string): HubInReach[] {
  return hubsServing(state, data, placeId).filter((entry) => entry.hub.role === 'storehouse');
}

export function stationsServing(state: GameState, data: GameData, placeId: string): HubInReach[] {
  return hubsServing(state, data, placeId).filter((entry) => entry.hub.role === 'station');
}

/** The buildings (not other hubs' platforms) a depot's, harbour's or station's carts reach, quickest first. */
export function buildingsServedByHub(state: GameState, data: GameData, hubId: string): { readonly building: Building; readonly tripSeconds: number }[] {
  return placesServedByHub(state, data, hubId)
    .map((entry) => ({ building: state.buildings[entry.place.id], tripSeconds: entry.tripSeconds }))
    .filter((entry): entry is { building: Building; tripSeconds: number } => entry.building !== undefined);
}
