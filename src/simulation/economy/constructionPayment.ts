// Who pays for a new building.
//
// Construction is paid from the island storage of the island it is built on.
// Harbours are the exception: their materials are shipped in, so a harbour
// may be paid from any one island's storage (its own island first, then the
// others oldest first). This is how the player gains a foothold on an island
// that has no storehouse yet.

import type { BuildingKind, GameData, ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { islandStorageTotals } from './islandStorage';
import { covers, shortfallBetween } from './resourceAmounts';

export type ConstructionPayer =
  | { readonly canPay: true; readonly payingIslandId: IslandId }
  /** `shortfall` is measured against the island the building would stand on. */
  | { readonly canPay: false; readonly shortfall: ResourceAmounts };

export function findConstructionPayer(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  buildingIslandId: IslandId,
): ConstructionPayer {
  const cost = data.buildings[buildingKind].constructionCost;
  const candidateIslandIds = islandsThatMayPay(state, buildingKind, buildingIslandId);
  const payingIslandId = candidateIslandIds.find((islandId) =>
    covers(islandStorageTotals(state, data, islandId), cost),
  );
  if (payingIslandId !== undefined) {
    return { canPay: true, payingIslandId };
  }
  return { canPay: false, shortfall: shortfallBetween(islandStorageTotals(state, data, buildingIslandId), cost) };
}

function islandsThatMayPay(state: GameState, buildingKind: BuildingKind, buildingIslandId: IslandId): IslandId[] {
  if (buildingKind !== 'harbour') {
    return [buildingIslandId];
  }
  const otherIslandIds = Object.keys(state.islands).filter((islandId) => islandId !== buildingIslandId);
  return [buildingIslandId, ...otherIslandIds];
}
