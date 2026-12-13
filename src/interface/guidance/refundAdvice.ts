// The way out when the stores are too thin even for the building that would
// refill them: demolishing refunds the full cost, so the least useful
// building goes and its goods come back. Never the only producer of a good
// the island has run out of, nor the cottage of the people who work it:
// its goods, however slowly they come, are the way forward.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { islandStorageTotals, isUnderConstruction, type Building, type GameState, type IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { guidanceText, resourceWords } from '../text';
import { problem, waiting } from './adviceTones';
import type { Advice } from './adviceTypes';
import { isLongHauled } from '../queries/cartService';
import { hasWorkedOutItsLand, isCollected } from './islandFacts';

/** Advice to knock down the least useful building on the island, to pay for `neededKind`. */
export function demolishForRefund(state: GameState, data: GameData, islandId: IslandId, neededKind: BuildingKind): Advice {
  const candidate = leastUsefulBuilding(state, data, islandId);
  const neededName = data.buildings[neededKind].displayName;
  if (candidate === null) {
    return waiting('savingUp', guidanceText.noWayToMakeYet(resourceWords(data, 'wood'), neededName));
  }
  return problem(
    'demolishToRecover',
    guidanceText.demolishToRecover(buildingName(state, data, candidate.id), neededName),
    { kind: 'demolish', buildingId: candidate.id },
    candidate.id,
  );
}

/**
 * A producer that has worked out its land (it makes nothing, and its hands
 * are wanted elsewhere), then a producer whose goods nobody collects, then a cottage whose residents
 * have no work, then any lived-in cottage: the cheapest loss. Buildings still
 * going up and cottages waiting for their first settlers were only just
 * advised, so knocking them down would go round in circles.
 */
function leastUsefulBuilding(state: GameState, data: GameData, islandId: IslandId): Building | null {
  const onIsland = Object.values(state.buildings).filter((building) => building.islandId === islandId);
  const buildings = onIsland.filter(
    (building) =>
      !data.buildings[building.kind].isStorehouse &&
      !isUnderConstruction(building) &&
      !isOnlyProducerOfAnEmptyGood(state, data, building, onIsland) &&
      !housesHandsOfOnlyProducer(state, data, building, onIsland),
  );
  const workedOut = buildings.find((building) => building.production !== null && hasWorkedOutItsLand(state, building));
  const uncollectedProducer = buildings.find(
    (building) => building.production !== null && !isCollected(state, data, building) && !isLongHauled(state, data, building),
  );
  const livedIn = buildings.filter((building) => (building.housing?.residentWorkerIds.length ?? 0) > 0);
  const cottageWithoutJobs = livedIn.find((building) =>
    building.housing?.residentWorkerIds.every((workerId) => state.workers[workerId]?.workplaceId === null),
  );
  return workedOut ?? uncollectedProducer ?? cottageWithoutJobs ?? livedIn[0] ?? null;
}

/**
 * True if the building makes a good the island's stores are out of, and
 * nothing else on the island makes it. One that has worked out its land
 * makes nothing, so it is not protected.
 */
export function isOnlyProducerOfAnEmptyGood(state: GameState, data: GameData, building: Building, onIsland: readonly Building[]): boolean {
  if (hasWorkedOutItsLand(state, building)) {
    return false;
  }
  const stored = islandStorageTotals(state, data, building.islandId);
  return outputsOf(data, building).some(
    (resource) =>
      (stored[resource] ?? 0) <= 0 &&
      onIsland.every((other) => other.id === building.id || !outputsOf(data, other).includes(resource)),
  );
}

/** A cottage whose residents work the only producer of a good the island is out of: without them it makes nothing. */
function housesHandsOfOnlyProducer(state: GameState, data: GameData, cottage: Building, onIsland: readonly Building[]): boolean {
  return (cottage.housing?.residentWorkerIds ?? []).some((workerId) => {
    const workplace = state.buildings[state.workers[workerId]?.workplaceId ?? ''];
    return workplace !== undefined && isOnlyProducerOfAnEmptyGood(state, data, workplace, onIsland);
  });
}

function outputsOf(data: GameData, building: Building): ResourceKind[] {
  const outputs = data.buildings[building.kind].production?.outputs ?? {};
  return data.resourceKinds.filter((resource) => (outputs[resource] ?? 0) > 0);
}
