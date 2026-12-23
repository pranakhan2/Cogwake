// Which goods people eat, and how much of them a store holds. Every food
// feeds people equally well, so the rules ask for "food" through here and
// never name a particular good; a new food only needs `isEaten` in its data.

import type { BuildingKind, GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import { amountOf } from '../economy/resourceAmounts';

/** The goods people eat, in the order the interface lists them. */
export function foodKinds(data: GameData): ResourceKind[] {
  return data.resourceKinds.filter((resource) => data.resources[resource].isEaten);
}

/** Units of food of every kind in the store. */
export function foodHeldIn(storage: ResourceAmounts, data: GameData): number {
  return foodKinds(data).reduce((total, kind) => total + amountOf(storage, kind), 0);
}

/** The table is varied when the store holds more than one kind of food. */
export function holdsVariedFood(storage: ResourceAmounts, data: GameData): boolean {
  return foodKinds(data).filter((kind) => amountOf(storage, kind) > 0).length > 1;
}

/** True for a building whose work yields something to eat (a farm, a fishery). */
export function makesFood(data: GameData, buildingKind: BuildingKind): boolean {
  const outputs = data.buildings[buildingKind].production?.outputs ?? {};
  return foodKinds(data).some((kind) => amountOf(outputs, kind) > 0);
}
