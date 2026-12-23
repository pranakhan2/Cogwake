// Advice for chapter 2's first goal, Cast a net: a fishery whose catch the
// home harbour (or the main store) collects, hands to work it, and somebody
// living near enough to eat what it lands.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { populationFiguresOf } from '../queries/population';
import { foodSourcesWithinWalk } from '../queries/foodSupply';
import { chapterTwoText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { hasSoundLand } from './buildingSites';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkedOutItsLand, hasWorkersAssigned, homeIslandId, storehousesOf } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { sitesWithinWalkOfAll, suggestedSites } from './siteSuggestions';
import { shortWalkSeconds } from './travelReach';

export function adviseOnCastANet(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null) {
    return foodFix;
  }
  const fishery = buildingsOfKind(state, homeIslandId, 'fishery').find((candidate) => !hasWorkedOutItsLand(state, candidate) && canHaveHands(state, data, candidate));
  if (fishery === undefined) {
    return adviceToBuildFishery(state, data);
  }
  const wait = waiting('waitForFish', chapterTwoText.waitForFish(progress.achieved, progress.required), fishery.id);
  return (
    adviceForProducer(state, data, fishery) ??
    adviceToLiveByTheFish(state, data) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ??
    wait
  );
}

/** False for a fishery nobody lives near and no cottage could be put near: another, elsewhere, is the way on. */
function canHaveHands(state: GameState, data: GameData, fishery: Building): boolean {
  return hasWorkersAssigned(fishery) || canBeLivedNear(state, data, fishery);
}

/** Whether a cottage stands within a short walk of the place, or could. */
function canBeLivedNear(state: GameState, data: GameData, place: Building): boolean {
  const cottageNearby: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId: place.islandId, purpose: { kind: 'withinWalkOf', placeIds: [place.id] } };
  return (
    buildingsOfKind(state, place.islandId, 'cottage').some((cottage) => shortWalkSeconds(state, data, place.tile, cottage.tile) !== null) ||
    sitesWithinWalkOfAll(state, data, cottageNearby).length > 0
  );
}

/** On open shore in the carts' reach of a store people can live by: the harbour if it is one, else any other. */
function adviceToBuildFishery(state: GameState, data: GameData): Advice {
  const everyStore = storehousesOf(state, data, homeIslandId);
  const livable = everyStore.filter((store) => canBeLivedNear(state, data, store));
  const stores = livable.length > 0 ? livable : everyStore;
  const harboursFirst = [...stores.filter((store) => store.kind === 'harbour'), ...stores.filter((store) => store.kind !== 'harbour')];
  const actions = harboursFirst.map((store): BuildAction => ({
    kind: 'build',
    buildingKind: 'fishery',
    islandId: homeIslandId,
    purpose: { kind: 'collectedBy', hubIds: [store.id] },
  }));
  const hasOpenWater = (action: BuildAction) => {
    const [best] = suggestedSites(state, data, action);
    return best !== undefined && hasSoundLand(state, data, 'fishery', homeIslandId, best);
  };
  const centre = state.islands[homeIslandId]?.centreTile ?? { column: 0, row: 0 };
  const anywhere: BuildAction = { kind: 'build', buildingKind: 'fishery', islandId: homeIslandId, purpose: { kind: 'nearTile', tile: harboursFirst[0]?.tile ?? centre } };
  const action = actions.find(hasOpenWater) ?? actions.find((candidate) => suggestedSites(state, data, candidate).length > 0) ?? anywhere;
  return buildOrSaveUp(state, data, step('buildFishery', chapterTwoText.buildFishery, action));
}

/** Fish lies in a store that no cottage's residents walk to: a cottage by it. Null while somebody can reach some. */
function adviceToLiveByTheFish(state: GameState, data: GameData): Advice | null {
  const storesWithFish = storehousesOf(state, data, homeIslandId).filter((store) => (store.storage.fish ?? 0) >= 1);
  const [nearest] = storesWithFish;
  const cottages = buildingsOfKind(state, homeIslandId, 'cottage');
  const eatsFrom = (cottage: Building) => new Set(foodSourcesWithinWalk(state, data, cottage, 'evenIfUnfinished').map((source) => source.id));
  if (nearest === undefined || cottages.some((cottage) => storesWithFish.some((store) => eatsFrom(cottage).has(store.id)))) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId: homeIslandId, purpose: { kind: 'withinWalkOf', placeIds: [nearest.id] } };
  return buildOrSaveUp(state, data, step('buildCottageForMoreWorkers', chapterTwoText.cottageByTheNets, action, nearest.id));
}
