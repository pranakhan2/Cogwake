// Advice for chapter 2's last goal, First steel: a steelworks on the home
// island, raised like any works (see worksGoalAdvice). Where the iron or the
// coal runs low the goals that first brought it in already know every way to
// mend its journey, so their advice is given.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { chapterTwoText } from '../text';
import { problem } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnCoalHome } from './coalGoalAdvice';
import { adviseOnFirstPour } from './firstPourAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, storedOnIsland, storehousesOf } from './islandFacts';
import { withARoadBetween } from './roadBetween';
import { adviseOnFoothold } from './seaGoalAdvice';
import { adviceToLoad, voyageToIronIsland } from './seaVoyage';
import { canSupply } from './supplyReach';
import { adviseOnWorksGoal, type WorksGoal } from './worksGoalAdvice';

const firstSteel: WorksGoal = {
  kind: 'steelworks',
  output: 'steel',
  inputs: [
    { resource: 'iron', adviceToBring: (state, data, steelworks, stock) => adviceForIronCutOff(state, data, steelworks) ?? adviceToBringIron(state, data, stock) },
    { resource: 'coal', adviceToBring: (state, data, _steelworks, stock) => adviseOnCoalHome(state, data, stock) },
  ],
  buildAdviceId: 'buildSteelworks',
  idleAdviceId: 'steelworksWaitingForInputs',
  waitAdviceId: 'waitForSteel',
  words: {
    build: chapterTwoText.buildSteelworks,
    buildAnotherLumberCamp: chapterTwoText.buildAnotherLumberCamp,
    waitingForInputs: chapterTwoText.steelworksWaitingForInputs,
    waitForOutput: chapterTwoText.waitForSteel,
  },
};

export function adviseOnFirstSteel(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnWorksGoal(state, data, firstSteel, progress);
}

/** Iron lies in a home store that nothing can carry it from, and no mine overseas is sending more: say so, and what would carry it. */
function adviceForIronCutOff(state: GameState, data: GameData, steelworks: Building): Advice | null {
  const store = storehousesOf(state, data, homeIslandId).find((candidate) => (candidate.storage.iron ?? 0) >= 1 && !canSupply(state, data, candidate, steelworks));
  if (store === undefined || buildingsOfKind(state, ironIslandId, 'ironMine').length > 0) {
    return null;
  }
  const cutOff = problem('ironCutOff', chapterTwoText.ironCutOff(buildingName(state, data, store.id), buildingName(state, data, steelworks.id)), null, store.id);
  return withARoadBetween(state, data, cutOff, store, steelworks);
}

/** Iron poured overseas comes home by ship; otherwise the ore does, to a smelter here. */
function adviceToBringIron(state: GameState, data: GameData, stock: GoalProgress): Advice {
  const voyage = voyageToIronIsland(state);
  if (voyage === null || buildingsOfKind(state, ironIslandId, 'ironMine').length === 0) {
    return adviseOnFoothold(state, data, { achieved: 0, required: 1 });
  }
  const pouredOverseas = storedOnIsland(state, data, ironIslandId, 'iron') >= 1 || buildingsOfKind(state, ironIslandId, 'smelter').length > 0;
  const loadIron = pouredOverseas ? adviceToLoad(data, voyage, voyage.homeward, ['iron'], 'loadShipReturn', chapterTwoText.loadIron) : null;
  return loadIron ?? adviseOnFirstPour(state, data, stock);
}
