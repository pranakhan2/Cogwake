// Advice for chapter 3's last goals. First bricks: a brickworks on the home
// island, raised like any works (see worksGoalAdvice), with the clay and the
// coal kept coming by the goals that first brought them. A street of
// townhouses: the oldest cottages rebuilt one after another, and bricks
// fired for whichever are still to do.

import type { GameData, ResourceKind } from '../../game-data';
import { isBeingRebuilt, isComplete, isUnderConstruction, rebuildCost, rebuildProgress, type Building, type GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { chapterThreeText, resourceWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnClayHome } from './clayGoalAdvice';
import { adviseOnCoalHome } from './coalGoalAdvice';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, mainStorehouseOf, storedOnIsland } from './islandFacts';
import { withARoadBetween } from './roadBetween';
import { adviseOnWorksGoal, storeCutOffFrom, type WorksGoal } from './worksGoalAdvice';

const words = chapterThreeText.bricks;

const firstBricks: WorksGoal = {
  kind: 'brickworks',
  output: 'bricks',
  inputs: [
    { resource: 'clay', adviceToBring: (state, data, brickworks, stock) => adviceIfCutOff(state, data, brickworks, 'clay') ?? adviseOnClayHome(state, data, stock) },
    { resource: 'coal', adviceToBring: (state, data, brickworks, stock) => adviceIfCutOff(state, data, brickworks, 'coal') ?? adviseOnCoalHome(state, data, stock) },
  ],
  buildAdviceId: 'buildBrickworks',
  idleAdviceId: 'brickworksWaitingForInputs',
  waitAdviceId: 'waitForBricks',
  words,
};

export function adviseOnFirstBricks(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnWorksGoal(state, data, firstBricks, progress);
}

/** What there is lies in a store no cart or train can fetch it from: say so, and what would carry it. */
function adviceIfCutOff(state: GameState, data: GameData, brickworks: Building, resource: ResourceKind): Advice | null {
  const store = storeCutOffFrom(state, data, brickworks, resource);
  if (store === null) {
    return null;
  }
  const text = words.cutOff(resourceWords(data, resource), buildingName(state, data, store.id), buildingName(state, data, brickworks.id));
  return withARoadBetween(state, data, problem('brickworksCutOff', text, null, store.id), store, brickworks);
}

export function adviseOnBrickStreet(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const townhouses = buildingsOfKind(state, homeIslandId, 'townhouse');
  const cottages = buildingsOfKind(state, homeIslandId, 'cottage').filter(isComplete);
  const beingRebuilt = cottages.filter(isBeingRebuilt);
  if (townhouses.length + beingRebuilt.length >= progress.required) {
    return adviceWhileTheStreetRises(state, data, townhouses, beingRebuilt, progress);
  }
  const hungerFix = adviceOnFood(state, data, homeIslandId);
  if (hungerFix !== null) {
    return hungerFix;
  }
  const [cottage] = cottages.filter((candidate) => !isBeingRebuilt(candidate));
  const bricksWanted = (cottage === undefined ? data.buildings.townhouse.constructionCost : rebuildCost(data, 'cottage', 'townhouse')).bricks ?? 0;
  const bricksStored = storedOnIsland(state, data, homeIslandId, 'bricks');
  if (bricksStored < bricksWanted) {
    return adviseOnFirstBricks(state, data, { achieved: bricksStored, required: bricksWanted });
  }
  if (cottage !== undefined) {
    const text = words.rebuildCottage(buildingName(state, data, cottage.id));
    return step('rebuildCottage', text, { kind: 'rebuild', buildingId: cottage.id, buildingKind: 'townhouse' }, cottage.id);
  }
  // No cottage is left to rebuild: a townhouse of its own, by the stores its residents eat from.
  const store = mainStorehouseOf(state, data, homeIslandId);
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'townhouse',
    islandId: homeIslandId,
    purpose: { kind: 'withinWalkOf', placeIds: store === null ? [] : [store.id] },
  };
  return buildOrSaveUp(state, data, step('buildTownhouse', words.buildTownhouse, action));
}

/** Enough are paid for: watch the last of them go up. */
function adviceWhileTheStreetRises(state: GameState, data: GameData, townhouses: readonly Building[], beingRebuilt: readonly Building[], progress: GoalProgress): Advice {
  const site = townhouses.find(isUnderConstruction);
  if (site !== undefined) {
    return adviceWhileUnderConstruction(state, data, site);
  }
  const [furthestAlong] = [...beingRebuilt].sort((first, second) => rebuildProgress(second) - rebuildProgress(first));
  return waiting('waitForTownhouses', words.waitForTownhouses(progress.achieved, progress.required), furthestAlong?.id ?? null);
}
