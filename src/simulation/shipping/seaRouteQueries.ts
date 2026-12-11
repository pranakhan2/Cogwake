// Questions other parts of the simulation ask about sea routes: which routes
// use a harbour, and which goods its ships load there (a harbour's carts keep
// a hold load of each in stock; see transportPlaces).

import type { ResourceKind } from '../../game-data';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import type { SeaRoute } from './seaRouteState';

export function seaRoutesUsingHarbour(state: GameState, harbourId: BuildingId): SeaRoute[] {
  return Object.values(state.seaRoutes).filter(
    (route) => route.originHarbourId === harbourId || route.destinationHarbourId === harbourId,
  );
}

/** The goods ships load at this harbour: each route's manifest for the direction that leaves from it. */
export function resourcesShippedFrom(state: GameState, harbourId: BuildingId): ResourceKind[] {
  const shipped = seaRoutesUsingHarbour(state, harbourId).flatMap((route) =>
    route.originHarbourId === harbourId ? route.manifests.outbound : route.manifests.return,
  );
  return [...new Set(shipped)];
}
