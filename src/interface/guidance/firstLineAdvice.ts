// Advice for the first goal, First line: a stretch of track with a station
// at each end. First the producers and cottages that keep the builders
// supplied, then the first stretch of the planned home loop (clearing
// anything standing on it), a quarry for the stone track eats, and a
// station at each end once the track is down.

import type { GameData } from '../../game-data';
import { previewTrackRemoval, tileAt, type Building, type GameState, type Railway, type TileCoordinate } from '../../simulation';
import { buildingName } from '../queries/names';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { firstStepBeforeWaiting } from './constructionAdvice';
import { adviceForFirstStuck, adviceWhileWaiting } from './homeGoalAdvice';
import { homeLoopPlanOf } from './homeLoopPlan';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, mainStorehouseOf, railwayOn, stationsOn } from './islandFacts';
import { adviceToLayTrack, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';
import { firstLineStationTiles } from './stationSites';

/**
 * Two stations on track: first the producers and cottages that keep the
 * builders supplied, then the first stretch of the planned loop, then a
 * station at each end once the track is down.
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
  if ((railway === null || railway.mainLine.tiles.length === 0) && trackWorks.length === 0) {
    const firstStretch = plan === null ? null : adviceToLayTrack(state, data, 'layFirstStretch', guidanceText.layFirstStretch, plan.firstStretch);
    return firstStretch ?? (plan === null ? null : adviceToClearTheWay(state, data, plan.firstStretch, depot)) ?? waiting('layFirstStretch', guidanceText.drawFirstLine);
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
  if (stationTiles.length + stationsOn(state, homeIslandId).length < 2) {
    const takeUp = adviceToTakeUpShortLine(state, data, railway);
    if (takeUp !== null) {
      return takeUp;
    }
  }
  const text = stationsOn(state, homeIslandId).length === 0 ? guidanceText.placeDepotStation : guidanceText.placeFarStation;
  for (const tile of stationTiles) {
    const station = adviceToPlaceStation(state, data, tile, text);
    if (station !== null) {
      return station;
    }
  }
  return basics.wait ?? adviceWhileWaiting(state, data, waiting('placeStation', guidanceText.placeStationOnTrack));
}

/** Take up a line too short for two stations, before any station stands on it, so a proper first stretch can go down. */
function adviceToTakeUpShortLine(state: GameState, data: GameData, railway: Railway): Advice | null {
  const tiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const removal = previewTrackRemoval(state, data, tiles);
  if (railway.mainLine.isLoop || stationsOn(state, homeIslandId).length > 0 || removal === null || removal.refusal !== null) {
    return null;
  }
  return step('takeUpShortLine', guidanceText.takeUpShortLine, { kind: 'removeTrack', drawnTiles: tiles });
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

/** Track eats stone: a quarry the depot reaches, where there is rock in its reach. */
function adviceToBuildQuarry(state: GameState, data: GameData, depot: Building): Advice | null {
  if (buildingsOfKind(state, homeIslandId, 'quarry').length > 0) {
    return null;
  }
  const action = collectedByDepot('quarry', depot);
  return suggestedSites(state, data, action).length === 0 ? null : buildOrSaveUp(state, data, step('buildQuarry', guidanceText.buildQuarry, action));
}

function collectedByDepot(kind: 'lumberCamp' | 'farm' | 'quarry', depot: Building): BuildAction {
  return { kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [depot.id] } };
}
