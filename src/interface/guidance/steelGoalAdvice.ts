// Advice for chapter 2's last goal, First steel: a steelworks on the home
// island near the stores that hold the coal and the iron, hands for it, and
// both goods kept coming. Where one runs low the goals that first brought it
// in already know every way to mend its journey, so their advice is given.

import type { GameData, ResourceKind } from '../../game-data';
import { goodsAboardCarts, type Building, type GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { chapterTwoText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnCoalHome } from './coalGoalAdvice';
import { adviseOnFirstPour } from './firstPourAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, ironIslandId, servedStationFor, storedOnIsland, storehousesOf } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviseOnFoothold } from './seaGoalAdvice';
import { adviceToLoad, voyageToIronIsland } from './seaVoyage';
import { suggestedSites } from './siteSuggestions';
import { isReachableByCart } from './travelReach';

/** Iron and coal for this many batches on hand is plenty for now; less, and more should be on its way. */
const batchesKeptOnHand = 5;
const campsEnoughForASteelworks = 2;

export function adviseOnFirstSteel(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const [steelworks] = buildingsOfKind(state, homeIslandId, 'steelworks');
  if (steelworks === undefined) {
    return adviceOnScarceWood(state, data) ?? buildOrSaveUp(state, data, step('buildSteelworks', chapterTwoText.buildSteelworks, siteForASteelworks(state, data)));
  }
  const batchesToGo = progress.required - onHandAtHome(state, 'steel') - (steelworks.production?.inputsTakenForCurrentCycle === true ? 1 : 0);
  return (
    adviceForProducer(state, data, steelworks) ??
    adviceIfRunningLow(state, data, steelworks, batchesToGo) ??
    adviceOnFood(state, data, homeIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ??
    adviceToWait(state, data, steelworks, progress)
  );
}

/**
 * A single lumber camp that also fuels a smelter may never put by the wood
 * for a steelworks: a second one, with hands for it. Null with the wood in
 * hand, or once more camps are at work.
 */
function adviceOnScarceWood(state: GameState, data: GameData): Advice | null {
  const camps = buildingsOfKind(state, homeIslandId, 'lumberCamp');
  if (storedOnIsland(state, data, homeIslandId, 'wood') >= (data.buildings.steelworks.constructionCost.wood ?? 0)) {
    return null;
  }
  if (camps.length >= campsEnoughForASteelworks) {
    return camps.map((camp) => adviceForProducer(state, data, camp)).find((advice) => advice !== null) ?? null;
  }
  const sites = storehousesOf(state, data, homeIslandId).map(
    (store): BuildAction => ({ kind: 'build', buildingKind: 'lumberCamp', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [store.id] } }),
  );
  const action = sites.find((candidate) => suggestedSites(state, data, candidate).length > 0);
  return action === undefined ? null : buildOrSaveUp(state, data, step('buildAnotherLumberCamp', chapterTwoText.buildAnotherLumberCamp, action));
}

/**
 * Within cart reach of the stores holding the most coal and the most iron,
 * if anywhere is; else by the coal, and its station too where trains call,
 * so they bring the iron.
 */
function siteForASteelworks(state: GameState, data: GameData): BuildAction {
  const fullestOf = (resource: ResourceKind) =>
    [...storehousesOf(state, data, homeIslandId)].sort((first, second) => (second.storage[resource] ?? 0) - (first.storage[resource] ?? 0))[0];
  const near = (hubs: readonly (Building | undefined)[]): BuildAction => ({
    kind: 'build',
    buildingKind: 'steelworks',
    islandId: homeIslandId,
    purpose: { kind: 'collectedBy', hubIds: [...new Set(hubs.flatMap((hub) => (hub === undefined ? [] : [hub.id])))] },
  });
  const [coalStore, ironStore] = [fullestOf('coal'), fullestOf('iron')];
  const nearBoth = near([coalStore, ironStore]);
  const station = coalStore === undefined ? null : servedStationFor(state, data, coalStore);
  if (coalStore === undefined || station === null || suggestedSites(state, data, nearBoth).length > 0) {
    return nearBoth;
  }
  return { ...nearBoth, purpose: { kind: 'collectedBy', hubIds: [coalStore.id, station.id] } };
}

/**
 * What to do about iron or coal running out before the goal is met, or what
 * is being waited for if the works already stands idle; null while there is enough.
 */
function adviceIfRunningLow(state: GameState, data: GameData, steelworks: Building, batchesToGo: number): Advice | null {
  const inputs = data.buildings.steelworks.production?.inputs ?? {};
  const isLow = (resource: ResourceKind) => withinReachOf(state, data, steelworks, resource) < (inputs[resource] ?? 0) * Math.min(batchesToGo, batchesKeptOnHand);
  const fetching = [isLow('iron') ? (adviceForIronCutOff(state, data, steelworks) ?? adviceToBringIron(state, data)) : null, isLow('coal') ? adviseOnCoalHome(state, data, untilStocked(state, data, 'coal')) : null];
  const isIdle = steelworks.production?.stall === 'missingInputs';
  return fetching.find((advice) => advice !== null && advice.tone !== 'waiting') ?? (isIdle ? (fetching.find((advice) => advice !== null) ?? null) : null);
}

/** Iron lies in a home store that nothing can carry it from, and no mine overseas is sending more: say so, and what would carry it. */
function adviceForIronCutOff(state: GameState, data: GameData, steelworks: Building): Advice | null {
  const store = storehousesOf(state, data, homeIslandId).find((candidate) => (candidate.storage.iron ?? 0) >= 1 && !canSupply(state, data, candidate, steelworks));
  if (store === undefined || buildingsOfKind(state, ironIslandId, 'ironMine').length > 0) {
    return null;
  }
  return problem('ironCutOff', chapterTwoText.ironCutOff(buildingName(state, data, store.id), buildingName(state, data, steelworks.id)), null, store.id);
}

/** Iron poured overseas comes home by ship; otherwise the ore does, to a smelter here. */
function adviceToBringIron(state: GameState, data: GameData): Advice {
  const voyage = voyageToIronIsland(state);
  if (voyage === null || buildingsOfKind(state, ironIslandId, 'ironMine').length === 0) {
    return adviseOnFoothold(state, data, { achieved: 0, required: 1 });
  }
  const pouredOverseas = storedOnIsland(state, data, ironIslandId, 'iron') >= 1 || buildingsOfKind(state, ironIslandId, 'smelter').length > 0;
  const loadIron = pouredOverseas ? adviceToLoad(data, voyage, voyage.homeward, ['iron'], 'loadShipReturn', chapterTwoText.loadIron) : null;
  return loadIron ?? adviseOnFirstPour(state, data, untilStocked(state, data, 'iron'));
}

function untilStocked(state: GameState, data: GameData, resource: ResourceKind): GoalProgress {
  const perBatch = data.buildings.steelworks.production?.inputs[resource] ?? 0;
  return { achieved: storedOnIsland(state, data, homeIslandId, resource), required: perBatch * batchesKeptOnHand };
}

/**
 * What the steelworks holds, what is on carts, and what stands in stores that
 * carts or trains can bring it from. Goods across a river with no bridge and
 * no train do not count: they never arrive, so more must come another way.
 */
function withinReachOf(state: GameState, data: GameData, steelworks: Building, resource: ResourceKind): number {
  const inStores = storehousesOf(state, data, homeIslandId)
    .filter((store) => canSupply(state, data, store, steelworks))
    .reduce((total, store) => total + (store.storage[resource] ?? 0), 0);
  return inStores + (steelworks.storage[resource] ?? 0) + goodsAboardCarts(state.carts, resource);
}

/** Carts can make the trip, however long, or trains call by both. */
function canSupply(state: GameState, data: GameData, store: Building, steelworks: Building): boolean {
  return (
    isReachableByCart(state, data, store.tile, steelworks.tile) ||
    (servedStationFor(state, data, steelworks) !== null && servedStationFor(state, data, store) !== null)
  );
}

/** In the home island's buildings and on carts anywhere: what is on the road still arrives. */
function onHandAtHome(state: GameState, resource: ResourceKind): number {
  const inBuildings = Object.values(state.buildings)
    .filter((building) => building.islandId === homeIslandId)
    .reduce((total, building) => total + (building.storage[resource] ?? 0), 0);
  return inBuildings + goodsAboardCarts(state.carts, resource);
}

function adviceToWait(state: GameState, data: GameData, steelworks: Building, progress: GoalProgress): Advice {
  return steelworks.production?.stall === 'missingInputs'
    ? waiting('steelworksWaitingForInputs', chapterTwoText.steelworksWaitingForInputs(buildingName(state, data, steelworks.id)), steelworks.id)
    : waiting('waitForSteel', chapterTwoText.waitForSteel(progress.achieved, progress.required), steelworks.id);
}
