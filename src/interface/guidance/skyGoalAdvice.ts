// Advice for chapter 5: Raise the airship dock, First flight (a dock on the
// sky island, an airship built and something set down there) and The crystal
// comes home. The sky island is settled like any mining island (see
// miningIslandAdvice), only by air: what differs is that its docks and the
// airship are paid for in steel, bricks and brass, which the works at home
// must have made first, and that nobody could ever have walked or sailed
// there to put up the first dock, which the words explain.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterFiveText } from '../text';
import { payOrSaveUp, waiting } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, skyIslandId } from './islandFacts';
import { adviseOnBringingGoodsHome, adviseOnReachingIsland, type MiningIsland } from './miningIslandAdvice';
import { adviceToReachTheHarbour } from './seaGoalAdvice';
import { adviceToLoad, voyageTo } from './seaVoyage';
import { adviceToMakeUpShortage } from './worksGoods';

const words = chapterFiveText.settlingTheSky;

const skyIsland: MiningIsland = {
  islandId: skyIslandId,
  dockKind: 'airshipDock',
  mineKind: 'crystalMine',
  good: 'aether',
  buildMineAdviceId: 'buildCrystalMine',
  waitForGoodsAdviceId: 'waitForCrystal',
  words,
};

export function adviseOnRaisingTheDock(state: GameState, data: GameData): Advice {
  const isStandingOrRising = buildingsOfKind(state, homeIslandId, 'airshipDock').length > 0;
  const shortage = isStandingOrRising ? null : adviceToPayTheWay(state, data);
  // The home dock alone: both ends of the voyage are taken to be here for now.
  return shortage ?? adviseOnReachingIsland(state, data, { ...skyIsland, islandId: homeIslandId });
}

export function adviseOnFirstFlight(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const voyage = voyageTo(state, skyIslandId, 'airshipDock');
  if (voyage === null) {
    return adviceToPayTheWay(state, data) ?? adviseOnBringingGoodsHome(state, data, skyIsland, progress);
  }
  const homeDock = state.buildings[voyage.homeHarbourId];
  return (
    adviceToLoad(data, voyage, voyage.outward, ['food', 'wood', 'stone'], 'loadShipOutbound', words.loadTheFirstFlight) ??
    (homeDock === undefined ? null : adviceToReachTheHarbour(state, data, homeDock)) ??
    waiting('shipBringsSupplies', words.waitForTheFirstFlight(progress.achieved, progress.required), voyage.homeHarbourId)
  );
}

export function adviseOnCrystalHome(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviceToPayTheWay(state, data) ?? adviseOnBringingGoodsHome(state, data, skyIsland, progress);
}

/** While the next dock, or the airship, costs more than the home stores hold; null once it can be paid for or all three are there. */
function adviceToPayTheWay(state: GameState, data: GameData): Advice | null {
  const next = nextExpense(state, data);
  if (next === null) {
    return null;
  }
  const affordable = waiting('saveForTheAirship', words.savingUp);
  const advice = adviceToMakeUpShortage(state, data, next.cost) ?? payOrSaveUp(state, data, affordable, next.name, homeIslandId, next.cost);
  return advice === affordable ? null : (adviceOnFood(state, data, homeIslandId) ?? advice);
}

function nextExpense(state: GameState, data: GameData): { readonly name: string; readonly cost: ResourceAmounts } | null {
  const isMissingADock = [homeIslandId, skyIslandId].some((islandId) => buildingsOfKind(state, islandId, 'airshipDock').length === 0);
  if (isMissingADock) {
    return { name: data.buildings.airshipDock.displayName, cost: data.buildings.airshipDock.constructionCost };
  }
  return voyageTo(state, skyIslandId, 'airshipDock') === null ? { name: words.theAirship, cost: data.vehicles.airship.cost } : null;
}
