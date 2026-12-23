// Advice for the last goal, First pour: the ore shipped home, a smelter by
// the home harbour (and its station, so trains bring the wood), and hands
// for the mine and the smelter. A player who smelts on the iron island
// instead is told what to wait for.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, servedStationFor } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviceOnceSupplied } from './overseasMaterials';
import { adviceToLoad, voyageToIronIsland } from './seaVoyage';

export function adviseOnFirstPour(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const voyage = voyageToIronIsland(state);
  const smelters = Object.values(state.buildings).filter((building) => building.kind === 'smelter');
  const isSmeltingOverseas = smelters.some((smelter) => smelter.islandId === ironIslandId);
  if (voyage !== null && !isSmeltingOverseas) {
    const oreHome = adviceToLoad(data, voyage, voyage.homeward, ['ironOre'], 'loadShipReturn', guidanceText.loadShipReturn);
    if (oreHome !== null) {
      return oreHome;
    }
    const [mine] = buildingsOfKind(state, ironIslandId, 'ironMine');
    const settling = mine === undefined ? null : adviceForProducer(state, data, mine);
    const keepMaterialsHome = adviceOnceSupplied(state, data, voyage, ironIslandId, settling);
    if (keepMaterialsHome !== null) {
      return keepMaterialsHome;
    }
  }
  const homeHarbour = voyage === null ? undefined : state.buildings[voyage.homeHarbourId];
  if (smelters.length === 0 && homeHarbour !== undefined) {
    // Beside the harbour for the ore, and its station too, so trains bring it wood.
    const harbourStation = servedStationFor(state, data, homeHarbour);
    const action: BuildAction = {
      kind: 'build',
      buildingKind: 'smelter',
      islandId: homeIslandId,
      purpose: { kind: 'collectedBy', hubIds: harbourStation === null ? [homeHarbour.id] : [homeHarbour.id, harbourStation.id] },
    };
    return buildOrSaveUp(state, data, step('buildSmelter', guidanceText.buildSmelter, action));
  }
  const fix = adviceForIronMaking(state, data, smelters);
  return (
    fix ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ??
    waiting('waitForIron', guidanceText.waitForIron(progress.achieved, progress.required))
  );
}

/** The mine and the smelter each need hands, and the smelter its ore and wood. */
function adviceForIronMaking(state: GameState, data: GameData, smelters: readonly Building[]): Advice | null {
  const mine = buildingsOfKind(state, ironIslandId, 'ironMine')[0];
  for (const producer of [...(mine === undefined ? [] : [mine]), ...smelters]) {
    const fix = adviceForProducer(state, data, producer);
    if (fix !== null) {
      return fix;
    }
  }
  const starvedSmelter = smelters.find((smelter) => smelter.production?.stall === 'missingInputs');
  if (starvedSmelter !== undefined && starvedSmelter.production?.completedCycles === 0) {
    return waiting('smelterWaitingForInputs', guidanceText.smelterWaitingForInputs(buildingName(state, data, starvedSmelter.id)), starvedSmelter.id);
  }
  return adviceOnFood(state, data, homeIslandId) ?? adviceOnFood(state, data, ironIslandId);
}
