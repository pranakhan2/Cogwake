// Advice for the two goals that grow the home railway: Reach farther (a side
// loop out towards the shore and back) and Harbour built (a station out on
// the side loop, the harbour beside it, and a longer train for the extra
// goods).

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, type GameState, type LoopRailway, type TileCoordinate } from '../../simulation';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { sideLoopServingTheShore } from './branchPlan';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceForFirstStuck } from './homeGoalAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, railwayOn, stationsOn, storehousesOf } from './islandFacts';
import { keptClearTileKeys, plannedBranch } from './keptClear';
import { adviceOnUnfinishedLines, adviceToDrawTrack, adviceToLengthenTrain, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { rememberedWhileGroundStands } from './rememberedSearches';
import { suggestedSites } from './siteSuggestions';
import { openStationTiles, sideLoopStation, sideLoopStationTile } from './stationSites';
import { adviceWhenStoresAreFull } from './storesAdvice';
import { isInCartReach } from './travelReach';
import { adviceToGiveTheTrainsWork } from './trainFreight';

export function adviseOnReachFarther(state: GameState, data: GameData): Advice {
  const works = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  if (works !== null) {
    return works;
  }
  const unfinished = adviceOnUnfinishedLines(state, data, homeIslandId);
  if (unfinished !== null) {
    return unfinished;
  }
  const branch = plannedBranch(state, data);
  const drawing = branch === null ? null : adviceToDrawTrack(state, data, 'layBranch', guidanceText.layBranch, branch.line, branch.towards);
  return drawing ?? adviceToKeepTheLineBusy(state, data) ?? waiting('layBranch', guidanceText.drawABranch);
}

/** A station out on the side loop, the harbour where its carts reach, and three goods wagons on the train. */
export function adviseOnHarbourBuilt(state: GameState, data: GameData): Advice {
  // The side loop and its station decide where the harbour goes: wait for them to be finished.
  const sideLoopWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  const stationWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['station']), 'waitForTrack', guidanceText.waitForTrack);
  if (sideLoopWorks !== null || stationWorks !== null) {
    return sideLoopWorks ?? stationWorks ?? waiting('waitForTrack', guidanceText.drawABranch);
  }
  const harbour = buildingsOfKind(state, homeIslandId, 'harbour')[0];
  // A side loop left short (the stores ran out) is worth finishing first; one that cannot wake must not hold up the harbour.
  const unfinished = harbour === undefined ? adviceOnUnfinishedLines(state, data, homeIslandId) : null;
  if (unfinished !== null && unfinished.id !== 'lineCannotWake') {
    return unfinished;
  }
  const railway = railwayOn(state, homeIslandId);
  const stationTile = railway === null ? null : sideLoopStationTile(state, data, railway);
  if (stationTile !== null) {
    const station = adviceToPlaceStation(state, data, stationTile, guidanceText.placeBranchStation);
    if (station !== null) {
      return station;
    }
  }
  if (harbour === undefined) {
    const branchStation = railway === null ? null : sideLoopStation(state, data, railway);
    const shore = railway === null ? null : shoreServedByTheTrack(state, data, railway);
    const action = harbourAction(state, data, branchStation?.id ?? null) ?? shore?.harbour ?? null;
    const station = action === null && shore !== null && shore.stationTile !== null ? adviceToPlaceStation(state, data, shore.stationTile, guidanceText.placeShoreStation) : null;
    const sideLoop = action === null && station === null && railway !== null ? adviceToReachTheShore(state, data, railway) : null;
    return station ?? sideLoop ?? buildOrSaveUp(state, data, step('buildHarbourAtHome', guidanceText.buildHarbourAtHome, action ?? harbourFacingTheIronIsland(state)));
  }
  const train = railway === null ? undefined : Object.values(railway.trains)[0];
  const longer = train === undefined ? null : adviceToLengthenTrain(state, data, homeIslandId, train);
  return longer ?? adviceWhileUnderConstruction(state, data, harbour);
}

/**
 * Where the side loop station's carts reach a harbour site, else any other
 * station's, else a storehouse's: a harbour no cart reaches would never get
 * goods to ship. Null if no hub reaches the shore.
 */
function harbourAction(state: GameState, data: GameData, stationId: string | null): BuildAction | null {
  const hubIds = [
    ...(stationId === null ? [] : [stationId]),
    ...stationsOn(state, homeIslandId).map((station) => station.id).filter((id) => id !== stationId),
    ...storehousesOf(state, data, homeIslandId).map((storehouse) => storehouse.id),
  ];
  return (
    hubIds
      .map((hubId): BuildAction => ({ kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [hubId] } }))
      .find((action) => suggestedSites(state, data, action).length > 0) ?? null
  );
}

/** Where no place on the track serves the shore (a side loop laid inland, say): another side loop out to it. */
function adviceToReachTheShore(state: GameState, data: GameData, railway: LoopRailway): Advice | null {
  const sideLoop = rememberedWhileGroundStands(state, 'sideLoopToTheShore', () => sideLoopServingTheShore(state, data, railway, keptClearTileKeys(state, data)));
  return sideLoop === null ? null : adviceToDrawTrack(state, data, 'layBranch', guidanceText.laySideLoopToTheShore, sideLoop.line, sideLoop.towards);
}

/** Facing the iron island, for want of any shore a cart reaches. */
function harbourFacingTheIronIsland(state: GameState): BuildAction {
  return { kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'nearTile', tile: state.islands[ironIslandId]?.centreTile ?? { column: 0, row: 0 } } };
}

/**
 * Where no hub has a harbour site the goal card would suggest: a harbour on
 * a shore site a station's carts reach, or, if no station's do, the track
 * tile nearest the shore where a station's would.
 */
function shoreServedByTheTrack(state: GameState, data: GameData, railway: LoopRailway): { readonly harbour: BuildAction | null; readonly stationTile: TileCoordinate | null } {
  // The sites the goal card would suggest for a harbour anywhere, so the one it picks near a station is among them.
  const nearTile = (tile: TileCoordinate): BuildAction => ({ kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'nearTile', tile } });
  const stations = Object.values(railway.stations);
  const [anyStation] = stations;
  if (anyStation === undefined) {
    return { harbour: null, stationTile: null };
  }
  const shore = suggestedSites(state, data, nearTile(anyStation.tile));
  const reachesTheShore = (tile: TileCoordinate) => shore.some((site) => isInCartReach(state, data, tile, site));
  const servedSite = stations.map((station) => shore.find((site) => isInCartReach(state, data, station.tile, site))).find((site) => site !== undefined);
  if (servedSite !== undefined) {
    return { harbour: nearTile(servedSite), stationTile: null };
  }
  const distanceToShore = (tile: TileCoordinate) => Math.min(...shore.map((site) => chebyshevDistanceTiles(site, tile)));
  const nearestFirst = openStationTiles(railway, data).sort((first, second) => distanceToShore(first) - distanceToShore(second));
  return { harbour: null, stationTile: nearestFirst.find(reachesTheShore) ?? null };
}

/** While the line runs: full stores first, then any home producer that is stuck, then goods for the trains if they have none. */
function adviceToKeepTheLineBusy(state: GameState, data: GameData): Advice | null {
  const producers = Object.values(state.buildings).filter((building) => building.islandId === homeIslandId && building.production !== null);
  const stuck = producers.map((producer) => adviceForFirstStuck(state, data, [producer])).find((advice) => advice !== null && advice.tone !== 'waiting') ?? null;
  return adviceWhenStoresAreFull(state, data) ?? stuck ?? adviceToGiveTheTrainsWork(state, data);
}
