// Advice for the three goals played on the home island: First timber
// (produce something), A roof and a meal (house and feed workers) and Iron
// horse (connect by rail). Each looks at the island and returns the one
// thing most worth doing next: fix what is stuck first, then the next step,
// and otherwise say what the player is waiting for. A building still going
// up is waited for only once there is no step the player could take meanwhile;
// while only waiting, a hitch in the balance of people and posts comes first.

import type { GameData } from '../../game-data';
import { isBuildingUnlocked, type Building, type GameState } from '../../simulation';
import { collectorsOf } from '../queries/catchment';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { firstStepBeforeWaiting } from './constructionAdvice';
import {
  buildingsOfKind,
  hasWorkersAssigned,
  homeIslandId,
  isCollected,
  mainStorehouseOf,
} from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer, adviceOnFood, adviceToLinkByRail } from './producerAdvice';

export interface GoalProgress {
  readonly achieved: number;
  readonly required: number;
}

/** Produce something: a lumber camp the depot can reach, with workers to run it. */
export function adviseOnFirstTimber(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const camps = buildingsOfKind(state, homeIslandId, 'lumberCamp');
  if (depot !== null && camps.length === 0) {
    const reach = data.buildings[depot.kind].catchmentRadiusTiles ?? 0;
    return buildOrSaveUp(state, data, step('buildLumberCamp', guidanceText.buildLumberCamp(reach), collectedByDepot('lumberCamp', depot)));
  }
  const fixes = firstStepBeforeWaiting([
    adviceForFirstStuck(state, data, camps),
    adviceOnFood(state, data, homeIslandId),
    adviceForFirstStuck(state, data, buildingsOfKind(state, homeIslandId, 'farm')),
  ]);
  if (fixes.step !== null) {
    return fixes.step;
  }
  if (depot !== null && buildingsOfKind(state, homeIslandId, 'farm').length === 0) {
    return buildOrSaveUp(state, data, step('buildFarm', guidanceText.farmWhileYouWait, collectedByDepot('farm', depot)));
  }
  return fixes.wait ?? adviceWhileWaiting(state, data, waiting('waitForWood', guidanceText.waitForWood(progress.required - progress.achieved)));
}

/** While the goal only needs time: a hitch in the balance of people and posts first, if there is one. */
function adviceWhileWaiting(state: GameState, data: GameData, wait: Advice): Advice {
  return adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ?? wait;
}

/**
 * Cottages housing this many workers serve the goal's meals in a few
 * minutes; fewer manage it, but slowly, so the guidance asks for this many.
 */
const workersHousedForBriskMeals = 12;

/** House and feed: a working farm, then cottages until enough mouths are eating. */
export function adviseOnARoofAndAMeal(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const farms = buildingsOfKind(state, homeIslandId, 'farm');
  const foodFix = adviceOnFood(state, data, homeIslandId);
  if (foodFix !== null) {
    return foodFix;
  }
  if (depot !== null && farms.length === 0) {
    return buildOrSaveUp(state, data, step('buildFarm', guidanceText.buildFarm, collectedByDepot('farm', depot)));
  }
  const farmFix = firstStepBeforeWaiting([adviceForFirstStuck(state, data, farms)]);
  if (farmFix.step !== null) {
    return farmFix.step;
  }
  // Spare beds and cottages still going up count: settlers will fill them, and more cottages would only overshoot.
  const figures = populationFiguresOf(state, data, homeIslandId);
  const housed = figures.housed + figures.spareBeds + figures.housingToCome;
  if (depot !== null && housed < workersHousedForBriskMeals) {
    const action: BuildAction = {
      kind: 'build',
      buildingKind: 'cottage',
      islandId: homeIslandId,
      purpose: { kind: 'withinWalkOf', buildingIds: [depot.id] },
    };
    return buildOrSaveUp(state, data, step('buildCottageForMoreWorkers', guidanceText.buildCottage(housed, workersHousedForBriskMeals), action));
  }
  return farmFix.wait ?? adviceWhileWaiting(state, data, waiting('waitForFood', guidanceText.waitForMeals(progress.achieved, progress.required)));
}

/** Connect by rail: a producer beyond the depot's reach, a station at each end, track between, workers. */
export function adviseOnIronHorse(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const distantProducers = producersBeyondStorehouseReach(state, data);
  const alreadyWorking = distantProducers.find((producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer));
  if (alreadyWorking === undefined) {
    const target = distantProducers[0];
    if (target !== undefined) {
      const fix = adviceToLinkByRail(state, data, target) ?? adviceForProducer(state, data, target);
      if (fix !== null) {
        return fix;
      }
    } else if (depot !== null) {
      const kind = isBuildingUnlocked(state, data, 'quarry') ? 'quarry' : 'lumberCamp';
      const action: BuildAction = {
        kind: 'build',
        buildingKind: kind,
        islandId: homeIslandId,
        purpose: { kind: 'beyondReachOf', storehouseId: depot.id },
      };
      const text = guidanceText.buildProducerForRailway(data.buildings[kind].displayName);
      return buildOrSaveUp(state, data, step('buildProducerForRailway', text, action));
    }
  }
  if (alreadyWorking !== undefined && hasVacantPosts(data, alreadyWorking)) {
    return adviceToFillPosts(state, data, alreadyWorking);
  }
  return (
    adviceOnFood(state, data, homeIslandId) ??
    adviceWhileWaiting(state, data, waiting('waitForCargo', guidanceText.waitForCargo(progress.achieved, progress.required)))
  );
}

function hasVacantPosts(data: GameData, producer: Building): boolean {
  return producer.assignedWorkerIds.length < data.buildings[producer.kind].workerPosts;
}

/** A short-handed producer on the railway fills the train slowly: a cottage nearby means more loads sooner. */
function adviceToFillPosts(state: GameState, data: GameData, producer: Building): Advice {
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'cottage',
    islandId: producer.islandId,
    purpose: { kind: 'withinWalkOf', buildingIds: [producer.id] },
  };
  const text = guidanceText.moreHandsForRailway(buildingName(state, data, producer.id));
  return buildOrSaveUp(state, data, step('buildCottageForWorkplace', text, action, producer.id));
}

/** The first producer that is collected and staffed needs nothing; otherwise the fix for the most promising one. */
function adviceForFirstStuck(state: GameState, data: GameData, producers: readonly Building[]): Advice | null {
  if (producers.some((producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer))) {
    return null;
  }
  const mostPromising = producers.find((producer) => isCollected(state, data, producer)) ?? producers[0];
  return mostPromising === undefined ? null : adviceForProducer(state, data, mostPromising);
}

/** Producers no depot or harbour reaches: only a train can fetch their goods. */
function producersBeyondStorehouseReach(state: GameState, data: GameData): Building[] {
  return Object.values(state.buildings).filter(
    (building) =>
      building.islandId === homeIslandId &&
      building.production !== null &&
      collectorsOf(state, data, building).every((collector) => !data.buildings[collector.kind].isStorehouse),
  );
}

function collectedByDepot(kind: 'lumberCamp' | 'farm', depot: Building): BuildAction {
  return { kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'collectedBy', serverIds: [depot.id] } };
}
