// Food system: food is a pooled need per cottage. Each cottage refills its
// pantry (its storage) from a depot, harbour or station within walking range,
// and eats foodEatenPerMinute from the pantry, tracked by
// housing.fedSecondsRemaining. Sets housing.residentsAreFed: fed workers work
// at full speed, hungry ones at hungryWorkSpeedFactor. Nobody starves or leaves.
// Each unit eaten is counted as a meal, which "A roof and a meal" measures.
//
// "Within walking range" is measured on foot, like a worker's walk, so food
// is not fetched across water. The pantry is refilled from the nearest source
// first. Food is eaten one whole unit at a time; a unit lasts
// 60 ÷ foodEatenPerMinute seconds.

import type { GameData, HousingDefinition } from '../../game-data';
import type { Building, HousingState } from '../economy/buildingState';
import { freeSpaceFor, storeInBuilding, takeFromBuilding } from '../economy/buildingStorage';
import { isComplete } from '../economy/constructionSites';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { walkingDistanceTo, walkingReachFrom } from './walkingPaths';

const secondsPerMinute = 60;

export function feedCottages(state: GameState, data: GameData): void {
  for (const building of Object.values(state.buildings)) {
    const housingDefinition = data.buildings[building.kind].housing;
    if (building.housing !== null && housingDefinition !== null && isComplete(building)) {
      refillPantry(state, data, building);
      eat(state, data, building, building.housing, housingDefinition);
    }
  }
}

function refillPantry(state: GameState, data: GameData, cottage: Building): void {
  if (freeSpaceFor(cottage, 'food', data) === 0) {
    return;
  }
  for (const source of foodSourcesWithinWalkingRange(state, data, cottage)) {
    const wanted = freeSpaceFor(cottage, 'food', data);
    if (wanted === 0) {
      return;
    }
    const taken = takeFromBuilding(source, 'food', wanted);
    storeInBuilding(cottage, { food: taken }, data);
  }
}

/** Depots, harbours and stations holding food that residents can walk to, nearest first. */
function foodSourcesWithinWalkingRange(state: GameState, data: GameData, cottage: Building): Building[] {
  const candidates = Object.values(state.buildings).filter(
    (building) =>
      building.islandId === cottage.islandId &&
      isFoodSource(data, building) &&
      amountOf(building.storage, 'food') > 0,
  );
  if (candidates.length === 0) {
    return [];
  }
  const reach = walkingReachFrom(state, cottage.islandId, cottage.tile, data.workers.walkingRangeTiles);
  return candidates
    .map((source) => ({ source, distanceTiles: walkingDistanceTo(reach, source.tile) }))
    .filter((candidate): candidate is { source: Building; distanceTiles: number } => candidate.distanceTiles !== null)
    .sort((first, second) => first.distanceTiles - second.distanceTiles)
    .map((candidate) => candidate.source);
}

/** Where a cottage may fetch food from: any complete storehouse, or a complete station's platform. */
export function isFoodSource(data: GameData, building: Building): boolean {
  return isComplete(building) && (data.buildings[building.kind].isStorehouse || building.kind === 'station');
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
