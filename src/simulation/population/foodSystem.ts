// Food system: food is a pooled need per cottage. Each cottage refills its
// pantry (its storage) from a depot, harbour or station platform its
// residents can walk to within the walking range (walkingRangeSeconds), and
// eats foodEatenPerMinute from the pantry, tracked by
// housing.fedSecondsRemaining. Sets housing.residentsAreFed: fed workers work
// at full speed, hungry ones at hungryWorkSpeedFactor. Nobody starves or leaves.
// Each unit eaten is counted as a meal.
//
// "Within walking range" is measured in time on foot, like a worker's walk:
// a road brings food nearer, a hill pushes it away, and food is never
// fetched across water except over a road bridge. The pantry is refilled
// from the quickest source first. Food is eaten one whole unit at a time; a
// unit lasts 60 ÷ foodEatenPerMinute seconds. Carts do not serve cottages,
// except that a long haul brings food to an empty pantry (roads/longHaul), so
// a cottage out of walking reach of any food is still fed.

import type { GameData, HousingDefinition, ResourceAmounts } from '../../game-data';
import type { Building, HousingState } from '../economy/buildingState';
import { freeSpaceFor, storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { isComplete } from '../economy/constructionSites';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { secondsTo } from '../roads/travelSearch';
import { secondsPerTick } from '../SimulationSystem';
import { walkingReachOf } from '../travel/stationDemand';
import { travelGridOf } from '../travel/travelNetwork';
import { transportPlacesOf } from '../travel/transportPlaces';
import type { TileCoordinate } from '../world/worldState';

const secondsPerMinute = 60;

/** Somewhere a cottage may fetch food from: a finished storehouse, or a station's platform. */
export interface FoodSource {
  readonly id: string;
  readonly tile: TileCoordinate;
  readonly storage: ResourceAmounts;
}

export function feedCottages(state: GameState, data: GameData): void {
  const places = transportPlacesOf(state, data);
  for (const building of Object.values(state.buildings)) {
    const housingDefinition = data.buildings[building.kind].housing;
    if (building.housing !== null && housingDefinition !== null && isComplete(building)) {
      refillPantry(state, data, building, places);
      eat(state, data, building, building.housing, housingDefinition);
    }
  }
}

function refillPantry(state: GameState, data: GameData, cottage: Building, places: ReturnType<typeof transportPlacesOf>): void {
  if (freeSpaceFor(cottage, 'food', data) === 0) {
    return;
  }
  for (const source of foodSourcesInReach(state, data, cottage, places)) {
    const wanted = freeSpaceFor(cottage, 'food', data);
    if (wanted === 0) {
      return;
    }
    const taken = Math.min(wanted, amountOf(source.storage, 'food'));
    source.storage.food = amountOf(source.storage, 'food') - taken;
    storeInBuilding(cottage, { food: taken }, data);
  }
}

/** Storehouses and platforms holding food that the cottage's residents can walk to, quickest first. */
export function foodSourcesInReach(
  state: GameState,
  data: GameData,
  cottage: Building,
  places: ReturnType<typeof transportPlacesOf> = transportPlacesOf(state, data),
): FoodSource[] {
  const candidates = foodSourcesOn(state, data, cottage.islandId).filter((source) => amountOf(source.storage, 'food') > 0);
  if (candidates.length === 0) {
    return [];
  }
  const reach = walkingReachOf(travelGridOf(state, data, cottage.islandId, places), data, cottage);
  return candidates
    .map((source) => ({ source, seconds: secondsTo(reach, source.tile) }))
    .filter((candidate): candidate is { source: FoodSource; seconds: number } => candidate.seconds !== null)
    .sort((first, second) => first.seconds - second.seconds)
    .map((candidate) => candidate.source);
}

/** The island's finished storehouses and station platforms, in a fixed order. */
export function foodSourcesOn(state: GameState, data: GameData, islandId: string): FoodSource[] {
  const storehouses = Object.values(state.buildings).filter((building) => building.islandId === islandId && isFoodSource(data, building));
  const platforms = Object.values(state.railways[islandId]?.stations ?? {});
  return [...storehouses, ...platforms];
}

/** Where a cottage may fetch food from, among buildings: any finished storehouse. */
export function isFoodSource(data: GameData, building: Building): boolean {
  return isComplete(building) && data.buildings[building.kind].isStorehouse;
}

function eat(state: GameState, data: GameData, cottage: Building, housing: HousingState, definition: HousingDefinition): void {
  if (housing.residentWorkerIds.length === 0) {
    return;
  }
  housing.fedSecondsRemaining = Math.max(0, housing.fedSecondsRemaining - secondsPerTick(data));
  if (housing.fedSecondsRemaining === 0 && takeFromBuilding(cottage, 'food', 1) === 1) {
    housing.fedSecondsRemaining = secondsPerMinute / definition.foodEatenPerMinute;
    state.statistics.mealsEatenInCottages += 1;
  }
  housing.residentsAreFed = housing.fedSecondsRemaining > 0;
}
