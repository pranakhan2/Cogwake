// Read-only questions about carts and walking that the interface and the
// debug window ask, answered from the GameState with the same searches the
// systems use (see travelNetwork). Nothing is changed.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import type { CartPlace } from '../roads/cartPlaces';
import { type BuildingService, placesServedBy, serviceOf } from '../roads/cartQueries';
import type { HubInReach } from '../roads/cartService';
import { nearestStorehouseFor } from '../roads/longHaul';
import type { RoadGround } from '../roads/roadPlan';
import { type RoadSuggestion, suggestRoad } from '../roads/roadSuggestion';
import { roadGroundOf } from '../works/worksGround';
import type { TravelReach } from '../roads/travelSearch';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { walkingReachOf } from './stationDemand';
import { cartViewOf, travelGridOf } from './travelNetwork';

/** The places carts see (buildings by building id, stations by station id), with their stock, offers and wants right now. */
export function cartPlacesOf(state: GameState, data: GameData): readonly CartPlace[] {
  return cartViewOf(state, data).places;
}

/**
 * Which hubs' carts reach a building or station, and which hub fetches each
 * good it makes and brings each good it wants. Null if there is no such place.
 */
export function cartServiceOf(state: GameState, data: GameData, placeId: string): BuildingService | null {
  const view = cartViewOf(state, data);
  const place = view.placeById.get(placeId);
  return place === undefined ? null : serviceOf(view, state.carts, place);
}

/**
 * The storehouse nearest the place by cart, however far: the one that would
 * long-haul its goods if nothing nearer took them. Null if no storehouse on
 * its island can get there, or there is no such place.
 */
export function nearestStorehouseByCart(state: GameState, data: GameData, placeId: string): HubInReach | null {
  const view = cartViewOf(state, data);
  const place = view.placeById.get(placeId);
  return place === undefined ? null : nearestStorehouseFor(view, place, () => true);
}

/** Everything a hub's (storehouse's or station's) carts reach, quickest first, with the one-way trip time. Empty if it is not a hub. */
export function placesServedByHub(state: GameState, data: GameData, hubId: string): { readonly place: CartPlace; readonly tripSeconds: number }[] {
  const view = cartViewOf(state, data);
  const hub = view.placeById.get(hubId);
  return hub === undefined ? [] : placesServedBy(view, hub);
}

/** Everywhere a worker gets to on foot from the tile within the walking range, or null off the land. */
export function walkingReachFromTile(state: GameState, data: GameData, tile: TileCoordinate): TravelReach | null {
  const islandId = tileAt(state.map, tile)?.islandId ?? null;
  return islandId === null ? null : walkingReachOf(travelGridOf(state, data, islandId), data, { tile });
}

/**
 * The road that would give a building or station its quickest cart trip to a
 * storehouse or station ("Would a road help?"), or null if none would. Pass
 * `ground` to plan round more than the world holds (tiles the player keeps
 * free, say); by default it is the ground as it is.
 */
export function suggestRoadFor(state: GameState, data: GameData, placeId: string, ground: RoadGround = roadGroundOf(state)): RoadSuggestion | null {
  const view = cartViewOf(state, data);
  const place = view.placeById.get(placeId);
  return place === undefined ? null : suggestRoad(view, ground, place, data.roads);
}
