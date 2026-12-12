// Advice about newcomers and hunger behind the population figures: why
// settlers are not coming (no beds although there is work, no food by the
// spare beds, spare beds with no work) and what to do for hungry people.

import type { GameData } from '../../game-data';
import { siteNeedsBuilders, workWaitingForHands, type GameState, type IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { constructionSitesOn, hungryCottagesOn, workplacesWithEmptyPosts, type PopulationFigures } from '../queries/population';
import { guidanceText, populationText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceToShipFoodTo } from './foodSupplyAdvice';
import { adviceOnFood, adviceWhenSettlersCannotEat } from './hungerAdvice';
import { homeIslandId, mainStorehouseOf, storedOnIsland } from './islandFacts';
import { cottageToStaff } from './producerAdvice';
import { usefulWorkplaceFor } from './workforceAdvice';

/**
 * Why newcomers are not coming, when it matters: no beds although there is
 * work for them, no food by the spare beds, or spare beds with no work.
 */
export function adviceForSettlersHeldBack(
  state: GameState,
  data: GameData,
  figures: PopulationFigures,
): { readonly label: string; readonly advice: Advice } | null {
  const islandId = figures.islandId;
  switch (figures.settlerHoldUp) {
    case null:
      return null;
    case 'noSpareBeds': {
      if (workWaitingForHands(state, data, islandId) <= 0) {
        return null;
      }
      return { label: populationText.noSpareBedsLabel, advice: adviceToHouseNewcomers(state, data, islandId) };
    }
    case 'noFoodInReach':
      return { label: populationText.noFoodInReachLabel, advice: adviceWhenSettlersCannotEat(state, data, islandId) };
    case 'noWorkWaiting': {
      const advice = figures.spareBeds > 0 ? adviceToGiveNewcomersWork(state, data, islandId) : null;
      return advice === null ? null : { label: populationText.noWorkWaitingLabel, advice };
    }
  }
}

/** A cottage by the workplace or site with the most work waiting, or by the stores. */
function adviceToHouseNewcomers(state: GameState, data: GameData, islandId: IslandId): Advice {
  const [workplace] = workplacesWithEmptyPosts(state, data, islandId);
  const site = constructionSitesOn(state, islandId).find((candidate) => siteNeedsBuilders(data, candidate));
  const target = workplace ?? site ?? mainStorehouseOf(state, data, islandId);
  if (target === null || target === undefined) {
    return waiting('settlersHeldBack', populationText.noSpareBedsAnywhere);
  }
  const text = target.id === workplace?.id ? populationText.noSpareBeds(buildingName(state, data, target.id)) : populationText.noSpareBedsAnywhere;
  return buildOrSaveUp(state, data, step('settlersHeldBack', text, cottageToStaff(state, data, target), target.id));
}

/** Spare beds but no work: a producer by the stores brings newcomers. */
export function adviceToGiveNewcomersWork(state: GameState, data: GameData, islandId: IslandId): Advice | null {
  const storehouse = mainStorehouseOf(state, data, islandId);
  const kind = usefulWorkplaceFor(state, data, islandId);
  if (storehouse === null || kind === null) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: kind, islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, step('settlersHeldBack', guidanceText.settlersNeedWork(data.buildings[kind].displayName), action));
}

/** No food in reach, or none in store: the food advice. Food in store: it is on its way. */
export function adviceForHunger(state: GameState, data: GameData, islandId: IslandId, hungry: number): Advice {
  const foodFix = adviceOnFood(state, data, islandId);
  if (foodFix !== null) {
    return foodFix;
  }
  const [firstHungry] = hungryCottagesOn(state, islandId);
  if (storedOnIsland(state, data, islandId, 'food') >= 1) {
    return waiting('pantriesRefilling', populationText.pantriesRefilling(hungry), firstHungry?.id ?? null);
  }
  if (islandId !== homeIslandId) {
    return adviceToShipFoodTo(state, data, islandId);
  }
  const storehouse = mainStorehouseOf(state, data, islandId);
  if (storehouse === null) {
    return waiting('pantriesRefilling', populationText.pantriesRefilling(hungry), firstHungry?.id ?? null);
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId, purpose: { kind: 'collectedBy', hubIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', populationText.farmCannotKeepUp(hungry), action, null));
}

