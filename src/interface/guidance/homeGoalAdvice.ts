// Advice for the second and third goals, played round the home depot (the
// first, First line, is in firstLineAdvice): Iron horse (the free first
// train, and goods out beyond the depot's reach for it to fetch, since trains
// run only for what is wanted) and Road inland (a road that
// brings a producer into the carts' reach). Each looks at the island and
// returns the one thing most worth doing next: fix what is stuck first,
// then the next step, and otherwise say what the player is waiting for. A
// building going up is waited for only once there is no step to take
// meanwhile; while only waiting, a hitch in people and posts comes first.

import type { GameData } from '../../game-data';
import { isBuildingUnlocked, type Building, type GameState } from '../../simulation';
import { collectingHubs } from '../queries/cartService';
import { buildingName } from '../queries/names';
import { populationFiguresOf, postsBeyondHands } from '../queries/population';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { hasSoundLand } from './buildingSites';
import { suggestedSites } from './siteSuggestions';
import { firstStepBeforeWaiting } from './constructionAdvice';
import { adviceWhenFoodRunsShort } from './farmingAdvice';
import { adviceOnFood } from './hungerAdvice';
import { hasWorkedOutItsLand, hasWorkersAssigned, homeIslandId, isCollected, mainStorehouseOf, railwayOn, stationsOn } from './islandFacts';
import { adviceToBuyTrain, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviceWhenCartsCannotKeepUp, adviceWhenRoadEndsAtFullStores, adviceWhenStoresAreFull } from './storesAdvice';
import { adviceToGiveTheTrainsWork, trainOnlyProducers } from './trainFreight';
import { isInCartReachOnlyByRoad } from './travelReach';

/** How long the card greets the company's free first train before moving on. */
const freeTrainWelcomeSeconds = 8;

export interface GoalProgress {
  readonly achieved: number;
  readonly required: number;
}

/** A train, then a producer by the far station that only the train can fetch from, with hands to work it. */
export function adviseOnIronHorse(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const railway = railwayOn(state, homeIslandId);
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null || depot === null || railway === null) {
    return foodFix ?? waiting('allGoalsReached', guidanceText.allGoalsReached);
  }
  // The first train comes free with the loop; only one taken off again is bought.
  const grant = railway.firstTrainGrant;
  if (Object.keys(railway.trains).length === 0) {
    const wasGiven = grant !== null && grant.freeTrainId !== null && railway.trainsOnTheWay.length === 0;
    const nearTile = stationsOn(state, homeIslandId)[0]?.tile ?? depot.tile;
    return (wasGiven ? adviceToBuyTrain(state, data, homeIslandId, nearTile) : null) ?? waiting('freeTrainOnItsWay', guidanceText.freeTrainOnItsWay);
  }
  if (grant !== null && grant.freeTrainId !== null && state.tick - grant.grantedAtTick < freeTrainWelcomeSeconds * data.simulation.ticksPerSecond) {
    return waiting('freeTrainArrived', guidanceText.freeTrainArrived);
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
  // A road producer with no land left to work brings nothing in: another is wanted.
  const roadFed = homeProducers(state).filter((producer) => isServedOnlyByRoad(state, data, producer) && !hasWorkedOutItsLand(state, producer));
  if (roadFed.length === 0) {
    const hubIds = [depot.id, ...stationsOn(state, homeIslandId).map((station) => station.id)];
    const actions = roadProducerKinds
      .filter((kind) => isBuildingUnlocked(state, data, kind))
      .map((kind): BuildAction => ({ kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'whereARoadBringsItIn', hubIds } }));
    // A kind whose best site has land enough to work first, then any with a site at all.
    const bestSiteIsSound = (candidate: BuildAction) => {
      const [best] = suggestedSites(state, data, candidate);
      return best !== undefined && hasSoundLand(state, data, candidate.buildingKind, homeIslandId, best);
    };
    const action = actions.find(bestSiteIsSound) ?? actions.find((candidate) => suggestedSites(state, data, candidate).length > 0) ?? actions[0];
    if (action !== undefined) {
      return buildOrSaveUp(state, data, step('buildProducerForRoad', guidanceText.buildProducerForRoad(data.buildings[action.buildingKind].displayName), action));
    }
  }
  const fix = firstStepBeforeWaiting([adviceForFirstStuck(state, data, roadFed)]);
  return (
    fix.step ??
    adviceWhenRoadEndsAtFullStores(state, data, roadFed) ??
    adviceWhenStoresAreFull(state, data) ??
    fix.wait ??
    adviceWhileWaiting(state, data, waiting('waitForRoadGoods', guidanceText.waitForRoadGoods(progress.achieved, progress.required)))
  );
}

/** While the goal only needs time: carts that cannot keep up with a farm, or a hitch in people and posts, first. */
export function adviceWhileWaiting(state: GameState, data: GameData, wait: Advice): Advice {
  return adviceWhenCartsCannotKeepUp(state, data) ?? adviceWhenFoodRunsShort(state, data) ?? adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ?? wait;
}

/** The first producer that is collected and staffed needs nothing; otherwise the fix for the most promising one, if it has one. */
export function adviceForFirstStuck(state: GameState, data: GameData, producers: readonly Building[]): Advice | null {
  if (producers.some((producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer))) {
    return null;
  }
  const mostPromising = producers.find((producer) => isCollected(state, data, producer)) ?? producers[0];
  const fix = mostPromising === undefined ? null : adviceForProducer(state, data, mostPromising);
  // A long haul does deliver, and goods no cart can reach (a loop drawn round the camp cuts it off) wait for
  // a station: a road to tap is worth a step, but with nothing to tap either would hold up everything else.
  const isAboutCollection = fix?.id === 'goodsComeByLongHaul' || fix?.id === 'goodsNotCollected';
  return isAboutCollection && fix.action === null ? null : fix;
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
