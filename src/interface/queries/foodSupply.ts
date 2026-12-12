// Where a cottage gets its food: the storehouses and station platforms its
// residents can walk to within the walking range, measured in seconds over
// the real land, the way the simulation's food system measures it.

import type { GameData } from '../../game-data';
import {
  foodSourcesOn,
  isFoodSource,
  travelGridOf,
  walkingReachFrom,
  walkingSecondsTo,
  type Building,
  type FoodSource,
  type GameState,
} from '../../simulation';

/**
 * Food sources the cottage's residents can walk to, nearest first, whether
 * or not they hold food now. With 'evenIfUnfinished', storehouses still
 * under construction count too: they will feed the cottage soon.
 */
export function foodSourcesWithinWalk(
  state: GameState,
  data: GameData,
  cottage: Building,
  sites: 'finishedOnly' | 'evenIfUnfinished' = 'finishedOnly',
): FoodSource[] {
  const reach = walkingReachFrom(travelGridOf(state, data, cottage.islandId), cottage.tile, data.roads);
  const risingStorehouses =
    sites === 'evenIfUnfinished'
      ? Object.values(state.buildings).filter(
          (building) => building.islandId === cottage.islandId && building.construction !== null && isFoodSource(data, { ...building, construction: null }),
        )
      : [];
  return [...foodSourcesOn(state, data, cottage.islandId), ...risingStorehouses]
    .map((source) => ({ source, seconds: walkingSecondsTo(reach, source.tile) }))
    .filter((candidate): candidate is { source: FoodSource; seconds: number } => candidate.seconds !== null)
    .sort((first, second) => first.seconds - second.seconds)
    .map((candidate) => candidate.source);
}

/** Food sources that are buildings (storehouses), as opposed to station platforms. */
export function isStorehouseSource(state: GameState, source: FoodSource): source is Building {
  return state.buildings[source.id] !== undefined;
}
