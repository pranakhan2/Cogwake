// Advice for the first goal, First line: the island's first loop of track
// with two stations on it. First the producers and cottages that keep the
// builders supplied (another camp or two while the loop is far out of reach
// of the stores), then a nudge to draw the first loop by hand (out past the
// far point of the loop the guidance has in mind and back to where it
// began, clearing anything standing on that loop), a word when a line stops
// short, a quarry for the stone stations eat, and the two stations once the
// track is awake, with a side loop to make room for the second where the
// track has none.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, islandStorageTotals, planDrawnStretch, tileAt, type Building, type GameState, type StretchPlan, type TileCoordinate } from '../../simulation';
import { buildingName } from '../queries/names';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { firstStepBeforeWaiting } from './constructionAdvice';
import { adviceForFirstStuck, adviceWhileWaiting } from './homeGoalAdvice';
import { homeLoopPlanOf, type HomeLoopPlan } from './homeLoopPlan';
import { adviceOnFood } from './hungerAdvice';
import { adviceToStaff } from './producerAdvice';
import { buildingsOfKind, hasWorkersAssigned, homeIslandId, mainStorehouseOf, railwayOn, stationsOn } from './islandFacts';
import { adviceOnUnfinishedLines, adviceToDrawTrack, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';
import { adviceToMakeRoomForAStation } from './roomForAStation';
import { firstLineStationTiles } from './stationSites';

/**
 * Two stations on the first loop: first the producers and cottages that
 * keep the builders supplied, then the first loop drawn by hand, then its
 * two stations once the track is awake.
 */
export function adviseOnFirstLine(state: GameState, data: GameData): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  if (depot === null) {
    return waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  const basics = adviceOnTheBasics(state, data, depot);
  if (basics.step !== null) {
    return basics.step;
  }
  const railway = railwayOn(state, homeIslandId);
  const trackWorks = worksUnderWay(state, homeIslandId, ['track']);
  const plan = homeLoopPlanOf(state, data);
  if ((railway === null || Object.keys(railway.track).length === 0) && trackWorks.length === 0) {
    const unfinished = adviceOnUnfinishedLines(state, data, homeIslandId);
    if (unfinished !== null) {
      return unfinished;
    }
    const idea = plan === null ? null : firstLoopIdea(state, data, plan, depot);
    const [camp] = buildingsOfKind(state, homeIslandId, 'lumberCamp');
    if (idea !== null && camp !== undefined && !leavesWoodForTheCamp(state, data, idea.line)) {
      return basics.wait ?? adviceToStaff(state, data, camp);
    }
    const moreWood = idea === null ? null : adviceToFetchWoodFaster(state, data, idea.line, depot);
    if (moreWood !== null) {
      return moreWood;
    }
    const firstLoop = idea === null ? null : adviceToDrawTrack(state, data, 'layFirstLoop', guidanceText.layFirstLoop, idea.line, idea.towards);
    return firstLoop ?? (plan === null ? null : adviceToClearTheWay(state, data, plan.tiles, depot)) ?? waiting('layFirstLoop', guidanceText.drawFirstLine);
  }
  const quarry = adviceToBuildQuarry(state, data, depot);
  if (quarry !== null) {
    return quarry;
  }
  const waitForWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track', 'station']), 'waitForTrack', guidanceText.waitForTrack);
  if (waitForWorks !== null || railway === null) {
    return waitForWorks ?? waiting('waitForTrack', guidanceText.drawFirstLine);
  }
  const stationTiles = firstLineStationTiles(state, data, railway, plan, depot);
  const text = stationsOn(state, homeIslandId).length === 0 ? guidanceText.placeDepotStation : guidanceText.placeFarStation;
  for (const tile of stationTiles) {
    const station = adviceToPlaceStation(state, data, tile, text);
    if (station !== null) {
      return station;
    }
  }
  const moreRoom = adviceToMakeRoomForAStation(state, data, railway, depot);
  if (moreRoom === null && stationTiles.length === 0 && stationsOn(state, homeIslandId).length > 0) {
    return problem('loopTooTight', guidanceText.loopTooTight, null, null);
  }
  return moreRoom ?? basics.wait ?? adviceWhileWaiting(state, data, waiting('placeStation', guidanceText.placeStationOnTrack));
}

/**
 * The loop the guidance has in mind, as a line drawn from its tile nearest
 * the depot round and back onto that tile, with the tile farthest from
 * there: the far point the player is nudged to draw out past.
 */
function firstLoopIdea(state: GameState, data: GameData, plan: HomeLoopPlan, depot: Building): { readonly line: StretchPlan; readonly towards: TileCoordinate } {
  const nearestDepot = plan.tiles.reduce((best, tile, index) => (chebyshevDistanceTiles(tile, depot.tile) < chebyshevDistanceTiles(plan.tiles[best] ?? tile, depot.tile) ? index : best), 0);
  const round = [...plan.tiles.slice(nearestDepot), ...plan.tiles.slice(0, nearestDepot)];
  const start = round[0] ?? depot.tile;
  const towards = round.reduce((farthest, tile) => (chebyshevDistanceTiles(tile, start) > chebyshevDistanceTiles(farthest, start) ? tile : farthest), start);
  return { line: planDrawnStretch(state, data, [...round, start]), towards };
}

/**
 * The loop takes most of the wood. Until a lumber camp has hands, what is
 * left after paying for it must still build a cottage for them, or wood
 * would stop coming in for good.
 */
function leavesWoodForTheCamp(state: GameState, data: GameData, loop: StretchPlan): boolean {
  if (buildingsOfKind(state, homeIslandId, 'lumberCamp').some(hasWorkersAssigned)) {
    return true;
  }
  const woodLeft = (islandStorageTotals(state, data, homeIslandId).wood ?? 0) - (loop.cost.wood ?? 0);
  return woodLeft >= (data.buildings.cottage.constructionCost.wood ?? 0);
}

/** Each this much wood the loop is short of is worth one more camp: below it, saving up is quicker than raising and staffing one. */
const woodShortWorthAnotherCamp = 30;
/** Beyond this many camps the depot's carts and the island's hands would not keep up. */
const mostCampsForTheLoop = 3;

/**
 * On a large island the loop costs far more wood than the stores hold, and
 * one camp brings it in slowly: another camp the depot's carts reach pays
 * for itself within a minute or two. Hands for a new camp come first, once it stands.
 */
function adviceToFetchWoodFaster(state: GameState, data: GameData, loop: StretchPlan, depot: Building): Advice | null {
  const woodShort = (loop.cost.wood ?? 0) - (islandStorageTotals(state, data, homeIslandId).wood ?? 0);
  if (woodShort <= 0) {
    return null;
  }
  const camps = buildingsOfKind(state, homeIslandId, 'lumberCamp');
  const [firstCamp, ...laterCamps] = camps;
  const unstaffed = laterCamps.find((camp) => !hasWorkersAssigned(camp));
  if (unstaffed !== undefined) {
    return adviceToStaff(state, data, unstaffed);
  }
  const campsWorthHaving = Math.min(mostCampsForTheLoop, 1 + Math.floor(woodShort / woodShortWorthAnotherCamp));
  const action = collectedByDepot('lumberCamp', depot);
  if (firstCamp === undefined || !hasWorkersAssigned(firstCamp) || camps.length >= campsWorthHaving || suggestedSites(state, data, action).length === 0) {
    return null;
  }
  return buildOrSaveUp(state, data, step('buildLumberCamp', guidanceText.anotherLumberCamp(woodShort), action));
}

/** The first building (never the depot) standing on the planned track, to knock down; null when the way is clear. */
function adviceToClearTheWay(state: GameState, data: GameData, tiles: readonly TileCoordinate[], depot: Building): Advice | null {
  const inTheWay = tiles
    .map((tile) => tileAt(state.map, tile)?.buildingId ?? null)
    .find((buildingId): buildingId is string => buildingId !== null && buildingId !== depot.id);
  if (inTheWay === undefined) {
    return null;
  }
  return problem('buildingInTheWay', guidanceText.buildingInTheWay(buildingName(state, data, inTheWay)), { kind: 'demolish', buildingId: inTheWay }, inTheWay);
}

/** A lumber camp and a farm the depot reaches, each with workers: what every early step is paid and fed from. */
function adviceOnTheBasics(state: GameState, data: GameData, depot: Building): { readonly step: Advice | null; readonly wait: Advice | null } {
  const camps = buildingsOfKind(state, homeIslandId, 'lumberCamp');
  if (camps.length === 0) {
    return { step: buildOrSaveUp(state, data, step('buildLumberCamp', guidanceText.buildLumberCamp(data.roads.carts.rangeSeconds), collectedByDepot('lumberCamp', depot))), wait: null };
  }
  const farms = buildingsOfKind(state, homeIslandId, 'farm');
  const fixes = firstStepBeforeWaiting([adviceForFirstStuck(state, data, camps), adviceOnFood(state, data, homeIslandId), adviceForFirstStuck(state, data, farms)]);
  if (fixes.step !== null || farms.length > 0) {
    return fixes;
  }
  return { step: buildOrSaveUp(state, data, step('buildFarm', guidanceText.buildFarm, collectedByDepot('farm', depot))), wait: fixes.wait };
}

/**
 * Stations eat stone: a quarry the depot reaches, where there is rock in its
 * reach. Only once the lumber camp has hands, or the quarry would take the
 * first settlers and wood would stop coming in.
 */
function adviceToBuildQuarry(state: GameState, data: GameData, depot: Building): Advice | null {
  if (buildingsOfKind(state, homeIslandId, 'quarry').length > 0 || !buildingsOfKind(state, homeIslandId, 'lumberCamp').some(hasWorkersAssigned)) {
    return null;
  }
  const action = collectedByDepot('quarry', depot);
  return suggestedSites(state, data, action).length === 0 ? null : buildOrSaveUp(state, data, step('buildQuarry', guidanceText.buildQuarry, action));
}

function collectedByDepot(kind: 'lumberCamp' | 'farm' | 'quarry', depot: Building): BuildAction {
  return { kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [depot.id] } };
}
