// The way out of hunger on an island with nobody working its farm (or its
// fishery: every building that makes food counts as a farm here). Settlers
// need food in reach of a bed, and food needs farmhands, so an island whose
// food has run out while its farm stands unstaffed would never get anyone
// new. The first farmhands therefore bring their own rations: while no farm
// on the island is worked and one has free posts, a bed counts as having
// food in reach if a resident could get from it to such a farm (or, where
// nobody lives at all, any bed does). Once anyone works a farm with land
// left to till, settlers need real food again: hands on a farm whose soil is
// worked out (or built over) grow nothing, so they do not count.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { makesFood } from './foodKinds';
import { hasVacancy } from './jobAssignmentSystem';
import { JourneyPlanner } from './journeyPlanner';

/** A test of whether a cottage's bed may take a settler on the farm's account; null when farms give no such leave. */
export type FarmhandBedTest = (cottage: Building) => boolean;

export function bedsForFarmhandsOn(state: GameState, data: GameData, islandId: IslandId): FarmhandBedTest | null {
  const farms = Object.values(state.buildings).filter((building) => building.islandId === islandId && makesFood(data, building.kind));
  const growsFood = (farm: Building) => state.naturalResources.producers[farm.id]?.pace !== 0;
  const freeFarms = farms.filter((farm) => hasVacancy(farm, data) && growsFood(farm));
  const someoneFarms = farms.some((farm) => farm.assignedWorkerIds.length > 0 && growsFood(farm));
  if (freeFarms.length === 0 || someoneFarms) {
    return null;
  }
  if (!Object.values(state.workers).some((worker) => worker.islandId === islandId)) {
    return () => true;
  }
  const planner = new JourneyPlanner(state, data);
  return (cottage) => freeFarms.some((farm) => planner.plan(islandId, cottage.tile, 'toWork', farm) !== null);
}
