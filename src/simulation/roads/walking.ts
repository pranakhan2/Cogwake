// Walking measured in time, shaped to replace population/walkingPaths at
// integration. Workers walk the same travel grid as carts at their own pace:
// faster on roads, slower over slopes off-road, never up a steep face or
// across water except by a road bridge, and round buildings rather than
// through them. A walk's range is in seconds (walkingRangeSeconds), so a
// road lets people live farther from work, stations and food.

import type { RoadSettings } from '../../game-data/roads';
import type { TileCoordinate } from '../world/worldState';
import type { TimedPath } from './timedPath';
import { pathTo, secondsTo, travelReachFrom, type TravelReach } from './travelSearch';
import type { TravelGrid } from './travelGrid';

/** Everywhere a walker gets to from `start` within the walking range (or the limit given). */
export function walkingReachFrom(grid: TravelGrid, start: TileCoordinate, settings: RoadSettings, maximumSeconds = settings.walkingRangeSeconds): TravelReach {
  return travelReachFrom(grid, start, settings.walkingPace, maximumSeconds);
}

export function walkingSecondsTo(reach: TravelReach, destination: TileCoordinate): number | null {
  return secondsTo(reach, destination);
}

/** The quickest walk to the destination, with the time each tile is reached; null if out of reach. */
export function walkTo(reach: TravelReach, destination: TileCoordinate): TimedPath | null {
  return pathTo(reach, destination);
}
