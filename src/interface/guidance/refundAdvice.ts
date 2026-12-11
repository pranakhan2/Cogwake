// The way out when the stores are too thin even for the building that would
// refill them: demolishing refunds the full cost, so the least useful
// building goes and its goods come back.

import type { BuildingKind, GameData } from '../../game-data';
import type { Building, GameState, IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { guidanceText, resourceWords } from '../text';
import { problem, waiting } from './adviceTones';
import type { Advice } from './adviceTypes';
import { isCollected } from './islandFacts';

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

/** A producer whose goods nobody collects, then an empty cottage, then any cottage: the cheapest loss. */
function leastUsefulBuilding(state: GameState, data: GameData, islandId: IslandId): Building | null {
  const buildings = Object.values(state.buildings).filter(
    (building) => building.islandId === islandId && !data.buildings[building.kind].isStorehouse,
  );
  const uncollectedProducer = buildings.find(
    (building) => building.production !== null && !isCollected(state, data, building),
  );
  const cottageWithoutJobs = buildings.find(
    (building) =>
      building.housing !== null &&
      building.housing.residentWorkerIds.every((workerId) => state.workers[workerId]?.workplaceId === null),
  );
  const anyCottage = buildings.find((building) => building.housing !== null);
  return uncollectedProducer ?? cottageWithoutJobs ?? anyCottage ?? buildings[0] ?? null;
}
