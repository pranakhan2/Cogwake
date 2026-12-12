// Advice for the first three goals, played round the home depot: First line
// (a stretch of track with a station at each end), Iron horse (a train, and
// goods out at the far station for it to fetch) and Road inland (a road that
// brings a producer into the carts' reach). Each looks at the island and
// returns the one thing most worth doing next: fix what is stuck first,
// then the next step, and otherwise say what the player is waiting for. A
// building going up is waited for only once there is no step to take
// meanwhile; while only waiting, a hitch in people and posts comes first.

import type { GameData } from '../../game-data';
import { isBuildingUnlocked, previewTrackRemoval, tileAt, type Building, type GameState, type Railway, type TileCoordinate } from '../../simulation';
import { collectingHubs } from '../queries/cartService';
import { buildingName } from '../queries/names';
import { populationFiguresOf, postsBeyondHands } from '../queries/population';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { suggestedSites } from './siteSuggestions';
import { firstStepBeforeWaiting } from './constructionAdvice';
import { adviceWhenFoodRunsShort } from './farmingAdvice';
import { homeLoopPlanOf } from './homeLoopPlan';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkersAssigned, homeIslandId, isCollected, mainStorehouseOf, railwayOn, stationsOn } from './islandFacts';
import { adviceToBuyTrain, adviceToLayTrack, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviceWhenCartsCannotKeepUp, adviceWhenStoresAreFull } from './storesAdvice';
import { adviceToGiveTheTrainsWork, trainOnlyProducers } from './trainFreight';
import { firstLineStationTiles } from './stationSites';
import { isInCartReachOnlyByRoad } from './travelReach';

export interface GoalProgress {
  readonly achieved: number;
  readonly required: number;
}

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

/** A train, then a producer by the far station that only the train can fetch from, with hands to work it. */
export function adviseOnIronHorse(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const railway = railwayOn(state, homeIslandId);
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null || depot === null || railway === null) {
    return foodFix ?? waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  const stations = stationsOn(state, homeIslandId);
  const byDistanceFromDepot = [...stations].sort((first, second) => distanceBetween(first.tile, depot.tile) - distanceBetween(second.tile, depot.tile));
  const nearStation = byDistanceFromDepot[0];
  if (Object.keys(railway.trains).length === 0 && nearStation !== undefined) {
    const train = adviceToBuyTrain(state, data, homeIslandId, nearStation.tile);
    if (train !== null) {
      return train;
    }
  }
  const trainFed = trainOnlyProducers(state, data);
  const forTheTrain = adviceToGiveTheTrainsWork(state, data);
  if (forTheTrain !== null) {
    return forTheTrain;
  }
  const fix = firstStepBeforeWaiting([adviceForFirstStuck(state, data, trainFed)]);
  if (fix.step !== null) {
    return fix.step;
  }
  const shortHanded = trainFed.find((producer) => hasVacantPosts(data, producer));
  const handsAreComing = postsBeyondHands(populationFiguresOf(state, data, homeIslandId)) <= 0;
  if (shortHanded !== undefined && !handsAreComing) {
    return adviceToFillPosts(state, data, shortHanded);
  }
  return (
    adviceWhenStoresAreFull(state, data) ??
    fix.wait ??
    adviceWhileWaiting(state, data, waiting('waitForTrainLoads', guidanceText.waitForTrainLoads(progress.achieved, progress.required)))
  );
}

/** Producers worth a road, the likeliest to find a site first. */
const roadProducerKinds = ['lumberCamp', 'quarry', 'farm'] as const;

/** A producer beyond every hub's reach, a road to bring it in, and hands to work it. */
export function adviseOnRoadInland(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null || depot === null) {
    return foodFix ?? waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  const uncollected = homeProducers(state).find((producer) => !isCollected(state, data, producer));
  if (uncollected !== undefined) {
    return adviceForProducer(state, data, uncollected) ?? waiting('waitForRoadGoods', guidanceText.waitForRoadGoods(progress.achieved, progress.required));
  }
  const roadWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['road']), 'waitForRoadGoods', guidanceText.waitForRoad);
  if (roadWorks !== null) {
    return roadWorks;
  }
  const roadFed = homeProducers(state).filter((producer) => isServedOnlyByRoad(state, data, producer));
  if (roadFed.length === 0) {
    const hubIds = [depot.id, ...stationsOn(state, homeIslandId).map((station) => station.id)];
    const actions = roadProducerKinds
      .filter((kind) => isBuildingUnlocked(state, data, kind))
      .map((kind): BuildAction => ({ kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'whereARoadBringsItIn', hubIds } }));
    const action = actions.find((candidate) => suggestedSites(state, data, candidate).length > 0) ?? actions[0];
    if (action !== undefined) {
      return buildOrSaveUp(state, data, step('buildProducerForRoad', guidanceText.buildProducerForRoad(data.buildings[action.buildingKind].displayName), action));
    }
  }
  const fix = firstStepBeforeWaiting([adviceForFirstStuck(state, data, roadFed)]);
  return (
    fix.step ??
    adviceWhenStoresAreFull(state, data) ??
    fix.wait ??
    adviceWhileWaiting(state, data, waiting('waitForRoadGoods', guidanceText.waitForRoadGoods(progress.achieved, progress.required)))
  );
}

/** While the goal only needs time: carts that cannot keep up with a farm, or a hitch in people and posts, first. */
export function adviceWhileWaiting(state: GameState, data: GameData, wait: Advice): Advice {
  return adviceWhenCartsCannotKeepUp(state, data) ?? adviceWhenFoodRunsShort(state, data) ?? adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ?? wait;
}

/** The first producer that is collected and staffed needs nothing; otherwise the fix for the most promising one. */
export function adviceForFirstStuck(state: GameState, data: GameData, producers: readonly Building[]): Advice | null {
  if (producers.some((producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer))) {
    return null;
  }
  const mostPromising = producers.find((producer) => isCollected(state, data, producer)) ?? producers[0];
  return mostPromising === undefined ? null : adviceForProducer(state, data, mostPromising);
}

function hasVacantPosts(data: GameData, producer: Building): boolean {
  return producer.assignedWorkerIds.length < data.buildings[producer.kind].workerPosts;
}

/** A short-handed producer on the railway fills the train slowly: a cottage nearby means more loads sooner. */
function adviceToFillPosts(state: GameState, data: GameData, producer: Building): Advice {
  const action: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId: producer.islandId, purpose: { kind: 'withinWalkOf', placeIds: [producer.id] } };
  const text = guidanceText.moreHandsForRailway(buildingName(state, data, producer.id));
  return buildOrSaveUp(state, data, step('buildCottageForWorkplace', text, action, producer.id));
}

function homeProducers(state: GameState): Building[] {
  return Object.values(state.buildings).filter((building) => building.islandId === homeIslandId && building.production !== null);
}

/** Producers whose every collecting hub reaches them only thanks to a road. */
function isServedOnlyByRoad(state: GameState, data: GameData, producer: Building): boolean {
  const hubs = collectingHubs(state, data, producer);
  return hubs.length > 0 && hubs.every((entry) => isInCartReachOnlyByRoad(state, data, entry.hub.tile, producer.tile));
}

function collectedByDepot(kind: 'lumberCamp' | 'farm' | 'quarry', depot: Building): BuildAction {
  return { kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [depot.id] } };
}

function distanceBetween(first: { column: number; row: number }, second: { column: number; row: number }): number {
  return Math.hypot(first.column - second.column, first.row - second.row);
}
