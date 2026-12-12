// Advice for the three goals that grow the home railway: Close the loop (the
// rest of the planned loop, so trains run round instead of shuffling as a
// convoy), Reach farther (a branch out towards the shore) and Harbour built
// (a station at the branch's end, the harbour beside it, and a longer train
// for the extra goods).

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { closingRouteFor } from './closingRoute';
import { adviceForFirstStuck, adviceWhileWaiting, type GoalProgress } from './homeGoalAdvice';
import { homeLoopPlanOf } from './homeLoopPlan';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, railwayOn, stationsOn, storehousesOf } from './islandFacts';
import { plannedBranch } from './keptClear';
import { adviceToLayTrack, adviceToLengthenTrain, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';
import { branchEndTile, stationAt } from './stationSites';
import { adviceWhenStoresAreFull } from './storesAdvice';
import { adviceToGiveTheTrainsWork } from './trainFreight';

export function adviseOnCloseTheLoop(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const railway = railwayOn(state, homeIslandId);
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null || railway === null) {
    return foodFix ?? waiting('closeTheLoop', guidanceText.drawTheLoop);
  }
  if (!railway.mainLine.isLoop) {
    const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForTrack', guidanceText.waitForTrack);
    if (works !== null) {
      return works;
    }
    const route = closingRouteFor(state, data, railway, homeLoopPlanOf(state, data));
    const closing = route === null ? null : adviceToLayTrack(state, data, 'closeTheLoop', guidanceText.closeTheLoop, route);
    return closing ?? waiting('closeTheLoop', guidanceText.drawTheLoop);
  }
  return adviceToKeepTheLineBusy(state, data) ?? adviceWhileWaiting(state, data, waiting('waitForLoopLoads', guidanceText.waitForLoopLoads(progress.achieved, progress.required)));
}

export function adviseOnReachFarther(state: GameState, data: GameData): Advice {
  const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  if (works !== null) {
    return works;
  }
  const branch = plannedBranch(state, data);
  const laying = branch === null ? null : adviceToLayTrack(state, data, 'layBranch', guidanceText.layBranch, branch.drag);
  return laying ?? adviceToKeepTheLineBusy(state, data) ?? waiting('layBranch', guidanceText.drawABranch);
}

/** A station at the branch's end, the harbour where its carts reach, and three goods wagons on the train. */
export function adviseOnHarbourBuilt(state: GameState, data: GameData): Advice {
  const railway = railwayOn(state, homeIslandId);
  const branchEnd = railway === null ? null : branchEndTile(railway);
  if (railway !== null && branchEnd !== null && stationAt(railway, branchEnd) === null) {
    const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['station']), 'waitForTrack', guidanceText.waitForTrack);
    const station = works ?? adviceToPlaceStation(state, data, branchEnd, guidanceText.placeBranchStation);
    if (station !== null) {
      return station;
    }
  }
  const harbour = buildingsOfKind(state, homeIslandId, 'harbour')[0];
  if (harbour === undefined) {
    const branchStation = branchEnd === null || railway === null ? null : stationAt(railway, branchEnd);
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', guidanceText.buildHarbourAtHome, harbourAction(state, data, branchStation?.id ?? null)));
  }
  const train = railway === null ? undefined : Object.values(railway.trains)[0];
  const longer = train === undefined ? null : adviceToLengthenTrain(state, data, homeIslandId, train);
  return longer ?? adviceWhileUnderConstruction(state, data, harbour);
}

/**
 * Where the branch station's carts reach a harbour site, else any other
 * station's, else a storehouse's: a harbour no cart reaches would never get
 * goods to ship. Facing the iron island only if no hub reaches the shore.
 */
function harbourAction(state: GameState, data: GameData, stationId: string | null): BuildAction {
  const hubIds = [
    ...(stationId === null ? [] : [stationId]),
    ...stationsOn(state, homeIslandId).map((station) => station.id).filter((id) => id !== stationId),
    ...storehousesOf(state, data, homeIslandId).map((storehouse) => storehouse.id),
  ];
  const served = hubIds
    .map((hubId): BuildAction => ({ kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [hubId] } }))
    .find((action) => suggestedSites(state, data, action).length > 0);
  return served ?? { kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'nearTile', tile: state.islands[ironIslandId]?.centreTile ?? { column: 0, row: 0 } } };
}

/** While the line runs: full stores first, then any home producer that is stuck, then goods for the trains if they have none. */
function adviceToKeepTheLineBusy(state: GameState, data: GameData): Advice | null {
  const producers = Object.values(state.buildings).filter((building) => building.islandId === homeIslandId && building.production !== null);
  const stuck = producers.map((producer) => adviceForFirstStuck(state, data, [producer])).find((advice) => advice !== null && advice.tone !== 'waiting') ?? null;
  return adviceWhenStoresAreFull(state, data) ?? stuck ?? adviceToGiveTheTrainsWork(state, data);
}
