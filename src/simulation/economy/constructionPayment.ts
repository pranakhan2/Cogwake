// Who pays for a new building.
//
// Construction is paid from the island storage of the island it is built on.
// Docks (harbours and airship docks) are the exception: their materials are
// brought in from outside, so a dock may be paid from any one island's storage (its own island first, then the
// others oldest first). This is how the player gains a foothold on an island
// that has no storehouse yet.

import type { BuildingKind, GameData, ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { islandStorageTotals } from './islandStorage';
import { covers, positiveEntriesOf, shortfallBetween } from './resourceAmounts';

export type ConstructionPayer =
  | { readonly canPay: true; readonly payingIslandId: IslandId }
  /**
   * `shortfall` is what the island nearest to paying still lacks: the island
   * the building would stand on, or for a dock whichever island that may
   * pay lacks least (its own island on a tie). A dock on an island with no
   * storehouse yet would otherwise always report its whole cost as missing.
   */
  | { readonly canPay: false; readonly shortfall: ResourceAmounts };

export function findConstructionPayer(
  state: GameState,
  data: GameData,
  buildingKind: BuildingKind,
  buildingIslandId: IslandId,
): ConstructionPayer {
  const cost = data.buildings[buildingKind].constructionCost;
  const candidateIslandIds = islandsThatMayPay(state, data, buildingKind, buildingIslandId);
  const payingIslandId = candidateIslandIds.find((islandId) =>
    covers(islandStorageTotals(state, data, islandId), cost),
  );
  if (payingIslandId !== undefined) {
    return { canPay: true, payingIslandId };
  }
  return { canPay: false, shortfall: smallestShortfall(state, data, candidateIslandIds, cost) };
}

/** The shortfall of the island that lacks the fewest units in all; the earliest candidate on a tie. */
function smallestShortfall(
  state: GameState,
  data: GameData,
  candidateIslandIds: readonly IslandId[],
  cost: ResourceAmounts,
): ResourceAmounts {
  const shortfalls = candidateIslandIds.map((islandId) =>
    shortfallBetween(islandStorageTotals(state, data, islandId), cost),
  );
  return shortfalls.reduce(
    (smallest, shortfall) => (totalUnits(shortfall) < totalUnits(smallest) ? shortfall : smallest),
    shortfalls[0] ?? cost,
  );
}

function totalUnits(amounts: ResourceAmounts): number {
  return positiveEntriesOf(amounts).reduce((total, [, quantity]) => total + quantity, 0);
}

function islandsThatMayPay(state: GameState, data: GameData, buildingKind: BuildingKind, buildingIslandId: IslandId): IslandId[] {
  if (data.buildings[buildingKind].berths === undefined) {
    return [buildingIslandId];
  }
  const otherIslandIds = Object.keys(state.islands).filter((islandId) => islandId !== buildingIslandId);
  return [buildingIslandId, ...otherIslandIds];
}
