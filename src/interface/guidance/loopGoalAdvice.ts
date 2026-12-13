// Advice for the two goals that grow the home railway: Reach farther (a side
// loop out towards the shore and back) and Harbour built (a station out on
// the side loop, the harbour beside it, and a longer train for the extra
// goods).

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceForFirstStuck } from './homeGoalAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, railwayOn, stationsOn, storehousesOf } from './islandFacts';
import { plannedBranch } from './keptClear';
import { adviceToLayCircuit, adviceToLengthenTrain, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';
import { sideLoopStation, sideLoopStationTile } from './stationSites';
import { adviceWhenStoresAreFull } from './storesAdvice';
import { adviceToGiveTheTrainsWork } from './trainFreight';

export function adviseOnReachFarther(state: GameState, data: GameData): Advice {
  const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  if (works !== null) {
    return works;
  }
  const branch = plannedBranch(state, data);
  const laying = branch === null ? null : adviceToLayCircuit(state, data, 'layBranch', guidanceText.layBranch, branch.drawnTiles);
  return laying ?? adviceToKeepTheLineBusy(state, data) ?? waiting('layBranch', guidanceText.drawABranch);
}

/** A station out on the side loop, the harbour where its carts reach, and three goods wagons on the train. */
export function adviseOnHarbourBuilt(state: GameState, data: GameData): Advice {
  // The side loop's station decides where the harbour goes: wait for the side loop to be finished.
  const sideLoopWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  if (sideLoopWorks !== null) {
    return sideLoopWorks;
  }
  const railway = railwayOn(state, homeIslandId);
  const stationTile = railway === null ? null : sideLoopStationTile(state, data, railway);
  if (stationTile !== null) {
    const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['station']), 'waitForTrack', guidanceText.waitForTrack);
    const station = works ?? adviceToPlaceStation(state, data, stationTile, guidanceText.placeBranchStation);
    if (station !== null) {
      return station;
    }
  }
  const harbour = buildingsOfKind(state, homeIslandId, 'harbour')[0];
  if (harbour === undefined) {
    const branchStation = railway === null ? null : sideLoopStation(state, data, railway);
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', guidanceText.buildHarbourAtHome, harbourAction(state, data, branchStation?.id ?? null)));
  }
  const train = railway === null ? undefined : Object.values(railway.trains)[0];
  const longer = train === undefined ? null : adviceToLengthenTrain(state, data, homeIslandId, train);
  return longer ?? adviceWhileUnderConstruction(state, data, harbour);
}

/**
 * Where the side loop station's carts reach a harbour site, else any other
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
