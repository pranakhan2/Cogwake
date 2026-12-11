// What a sea route's two manifests add up to, for the manifest editor, the
// route's panel and the goal card: each direction named by the islands it
// sails between, and the goods switched on in both directions, which the
// ship unloads at one end only to load them straight back.

import type { GameData, ResourceKind } from '../../game-data';
import { islandStorageTotals, type GameState, type SeaRoute, type SeaRouteDirection } from '../../simulation';
import { islandName } from './islandOverview';

export const seaRouteDirections: readonly SeaRouteDirection[] = ['outbound', 'return'];

export function otherDirection(direction: SeaRouteDirection): SeaRouteDirection {
  return direction === 'outbound' ? 'return' : 'outbound';
}

/** The island a direction sails from and the one it sails to, by name. */
export function directionIslandNames(state: GameState, route: SeaRoute, direction: SeaRouteDirection): { readonly from: string; readonly to: string } {
  const islandOf = (harbourId: string) => islandName(state, state.buildings[harbourId]?.islandId ?? '');
  const origin = islandOf(route.originHarbourId);
  const destination = islandOf(route.destinationHarbourId);
  return direction === 'outbound' ? { from: origin, to: destination } : { from: destination, to: origin };
}

/** Goods switched on in both directions, in the game data's order. */
export function goodsGoingBothWays(data: GameData, route: SeaRoute): ResourceKind[] {
  return data.resourceKinds.filter(
    (resource) => route.manifests.outbound.includes(resource) && route.manifests.return.includes(resource),
  );
}

/**
 * The direction worth keeping for goods going both ways: the one leaving the
 * island that holds more of them, since that is where they come from.
 * Outbound on a tie, as the route was charted that way.
 */
export function directionToKeep(state: GameState, data: GameData, route: SeaRoute, resource: ResourceKind): SeaRouteDirection {
  const heldAt = (harbourId: string) => {
    const islandId = state.buildings[harbourId]?.islandId;
    return islandId === undefined ? 0 : (islandStorageTotals(state, data, islandId)[resource] ?? 0);
  };
  return heldAt(route.destinationHarbourId) > heldAt(route.originHarbourId) ? 'return' : 'outbound';
}

/** The manifest for `direction` with `resource` taken off it. */
export function manifestWithout(route: SeaRoute, direction: SeaRouteDirection, resource: ResourceKind): ResourceKind[] {
  return route.manifests[direction].filter((chosen) => chosen !== resource);
}
