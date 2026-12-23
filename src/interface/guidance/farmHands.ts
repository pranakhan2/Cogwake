// Hands for a farm when nobody can come to work it: newcomers settle only
// where there is food, and the stores have none because the farm stands
// empty. The way out is to free hands already on the island: knock down
// another producer (a full refund) so its workers take up the farm. One
// standing empty goes first, as its vacant posts would draw the freed hands
// away from the farm; then the one whose workers live nearest the farm.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, isUnderConstruction, makesFood, type Building, type GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { populationText } from '../text';
import { problem } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { hasWorkersAssigned } from './islandFacts';
import { isOnlyProducerOfAnEmptyGood } from './refundAdvice';

/** Advice to knock down a producer so its hands can work the farm; null if no producer can be spared. */
export function adviceToFreeHandsForTheFarm(state: GameState, data: GameData, farm: Building): Advice | null {
  const onIsland = Object.values(state.buildings).filter((building) => building.islandId === farm.islandId);
  const spareable = onIsland.filter(
    (building) => building.production !== null && !makesFood(data, building.kind) && !isUnderConstruction(building) && !isOnlyProducerOfAnEmptyGood(state, data, building, onIsland),
  );
  const standingEmpty = spareable.find((building) => !hasWorkersAssigned(building));
  const homeDistanceToFarm = (building: Building) =>
    Math.min(...building.assignedWorkerIds.map((workerId) => chebyshevDistanceTiles(state.buildings[state.workers[workerId]?.homeId ?? '']?.tile ?? building.tile, farm.tile)));
  const [nearestHands] = spareable.filter(hasWorkersAssigned).sort((first, second) => homeDistanceToFarm(first) - homeDistanceToFarm(second));
  const toGo = standingEmpty ?? nearestHands;
  if (toGo === undefined) {
    return null;
  }
  const text = populationText.freeHandsForTheFarm(buildingName(state, data, toGo.id), buildingName(state, data, farm.id));
  return problem('settlersHeldBack', text, { kind: 'demolish', buildingId: toGo.id }, toGo.id);
}
