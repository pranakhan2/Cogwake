// Where a cottage gets its food: the depots, harbours and stations within
// walking range, measured on foot the way the simulation's food system does.

import type { GameData } from '../../game-data';
import {
  isFoodSource,
  walkingDistanceTo,
  walkingReachFrom,
  type Building,
  type GameState,
} from '../../simulation';

/** Food sources the cottage's residents can walk to, nearest first, whether or not they hold food now. */
export function foodSourcesInReach(state: GameState, data: GameData, cottage: Building): Building[] {
  const reach = walkingReachFrom(state, cottage.islandId, cottage.tile, data.workers.walkingRangeTiles);
  return Object.values(state.buildings)
    .filter((building) => building.islandId === cottage.islandId && isFoodSource(data, building))
    .map((source) => ({ source, distanceTiles: walkingDistanceTo(reach, source.tile) }))
    .filter((candidate): candidate is { source: Building; distanceTiles: number } => candidate.distanceTiles !== null)
    .sort((first, second) => first.distanceTiles - second.distanceTiles)
    .map((candidate) => candidate.source);
}
