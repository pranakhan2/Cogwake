// The routers for the live game: the route the game works out for a drawn
// stretch of track or road, on the ground as it is now (tiles promised to
// works under way kept clear) and paid for from the island's storage. The
// interface calls these while the player drags, shows the route and its
// stop reason, and hands `route.plan.routeTiles` unchanged to previewTrack /
// previewRoad and the layTrack / layRoad commands.

import type { GameData, ResourceAmounts } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { routeTrack, type TrackRoute } from '../railway/trackRouting';
import { routeRoad, type RoadRoute } from '../roads/roadRouting';
import type { RouteRequest } from '../routing/routeTypes';
import { roadGroundOf, trackGroundOf } from './worksGround';
import { islandOfDrag } from './worksPreviews';

export function routeTrackFor(state: GameState, data: GameData, request: RouteRequest): TrackRoute {
  return routeTrack(trackGroundOf(state), state.railways, request, data.railway, { availableResources: storageFor(state, data, request) });
}

export function routeRoadFor(state: GameState, data: GameData, request: RouteRequest): RoadRoute {
  return routeRoad(roadGroundOf(state), state.roads, request, data.roads, { availableResources: storageFor(state, data, request) });
}

function storageFor(state: GameState, data: GameData, request: RouteRequest): ResourceAmounts {
  const islandId = islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]);
  return islandId === null ? {} : islandStorageTotals(state, data, islandId);
}
