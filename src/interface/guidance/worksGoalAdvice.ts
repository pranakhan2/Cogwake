// Advice for a goal met by one works on the home island that turns two goods
// into a third: a site near the stores that hold both, hands for it, and
// both goods kept coming. The steelworks (chapter 2), the brickworks
// (chapter 3) and the brassworks (chapter 4) are all raised this way; each brings its own words and its
// own way of having more of each good brought home.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { goodsAboardCarts, type Building, type GameState } from '../../simulation';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { resourceWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice, AdviceId } from './adviceTypes';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, mainStorehouseOf, servedStationFor, storedOnIsland, storehousesOf } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { withARoadBetween } from './roadBetween';
import { suggestedSites } from './siteSuggestions';
import { canSupply } from './supplyReach';

/** Goods for this many batches on hand is plenty for now; less, and more should be on its way. */
const batchesKeptOnHand = 5;
const campsEnoughForAWorks = 2;

export interface WorksInput {
  readonly resource: ResourceKind;
  /** How to have more of it brought to the home stores; `stock` is how much there is and how much would do. */
  readonly adviceToBring: (state: GameState, data: GameData, works: Building, stock: GoalProgress) => Advice;
}

export interface WorksGoal {
  readonly kind: BuildingKind;
  readonly output: ResourceKind;
  /** The most likely to run short first. The works goes by the store that holds the last. */
  readonly inputs: readonly [WorksInput, WorksInput];
  readonly buildAdviceId: AdviceId;
  readonly idleAdviceId: AdviceId;
  readonly waitAdviceId: AdviceId;
  readonly words: {
    readonly build: string;
    readonly buildAnotherLumberCamp: string;
    readonly waitingForInputs: (worksName: string) => string;
    readonly waitForOutput: (stored: number, required: number) => string;
  };
}

/** `progress` is the output in the home stores, of what is asked for. */
export function adviseOnWorksGoal(state: GameState, data: GameData, goal: WorksGoal, progress: GoalProgress): Advice {
  const [works] = buildingsOfKind(state, homeIslandId, goal.kind);
  if (works === undefined) {
    return adviceOnScarceWood(state, data, goal) ?? buildOrSaveUp(state, data, step(goal.buildAdviceId, goal.words.build, siteForTheWorks(state, data, goal)));
  }
  const madePerBatch = data.buildings[goal.kind].production?.outputs[goal.output] ?? 1;
  const stillToMake = progress.required - onHandAtHome(state, goal.output);
  const batchesToGo = Math.ceil(stillToMake / madePerBatch) - (works.production?.inputsTakenForCurrentCycle === true ? 1 : 0);
  return (
    adviceForProducer(state, data, works) ??
    adviceIfRunningLow(state, data, goal, works, batchesToGo) ??
    adviceOnFood(state, data, homeIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ??
    adviceToWait(state, data, goal, works, progress)
  );
}

/**
 * A single lumber camp that also fuels a smelter may never put by the wood
 * for a works: a second one, with hands for it. Null with the wood in
 * hand, or once more camps are at work.
 */
function adviceOnScarceWood(state: GameState, data: GameData, goal: WorksGoal): Advice | null {
  const camps = buildingsOfKind(state, homeIslandId, 'lumberCamp');
  if (storedOnIsland(state, data, homeIslandId, 'wood') >= (data.buildings[goal.kind].constructionCost.wood ?? 0)) {
    return null;
  }
  if (camps.length >= campsEnoughForAWorks) {
    return camps.map((camp) => adviceForProducer(state, data, camp)).find((advice) => advice !== null) ?? null;
  }
  const sites = storehousesOf(state, data, homeIslandId).map(
    (store): BuildAction => ({ kind: 'build', buildingKind: 'lumberCamp', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [store.id] } }),
  );
  const action = sites.find((candidate) => suggestedSites(state, data, candidate).length > 0);
  return action === undefined ? null : buildOrSaveUp(state, data, step('buildAnotherLumberCamp', goal.words.buildAnotherLumberCamp, action));
}

/**
 * Within cart reach of the stores holding the most of both goods, if
 * anywhere is; else by the last good's store, and its station too where
 * trains call, so they bring the other. A good that home has none of has no
 * say: it is the other's store the works must not be cut off from.
 */
function siteForTheWorks(state: GameState, data: GameData, goal: WorksGoal): BuildAction {
  const fullestOf = (resource: ResourceKind) =>
    storehousesOf(state, data, homeIslandId)
      .filter((store) => (store.storage[resource] ?? 0) >= 1)
      .sort((first, second) => (second.storage[resource] ?? 0) - (first.storage[resource] ?? 0))[0];
  const near = (hubs: readonly (Building | undefined)[]): BuildAction => ({
    kind: 'build',
    buildingKind: goal.kind,
    islandId: homeIslandId,
    purpose: { kind: 'collectedBy', hubIds: [...new Set(hubs.flatMap((hub) => (hub === undefined ? [] : [hub.id])))] },
  });
  const [otherInput, mainInput] = goal.inputs;
  const mainStore = fullestOf(mainInput.resource) ?? fullestOf(otherInput.resource) ?? mainStorehouseOf(state, data, homeIslandId) ?? undefined;
  const nearBoth = near([mainStore, fullestOf(otherInput.resource)]);
  const station = mainStore === undefined ? null : servedStationFor(state, data, mainStore);
  if (mainStore === undefined || station === null || suggestedSites(state, data, nearBoth).length > 0) {
    return nearBoth;
  }
  return { ...nearBoth, purpose: { kind: 'collectedBy', hubIds: [mainStore.id, station.id] } };
}

/**
 * What to do about either good running out before the goal is met, or, if
 * too little of one is left for even one more batch, what is being waited
 * for; null while there is enough.
 */
function adviceIfRunningLow(state: GameState, data: GameData, goal: WorksGoal, works: Building, batchesToGo: number): Advice | null {
  const perBatch = data.buildings[goal.kind].production?.inputs ?? {};
  const batchesInReach = (resource: ResourceKind) => withinReachOf(state, data, works, resource) / (perBatch[resource] ?? 1);
  const fetching = goal.inputs
    .filter(({ resource }) => batchesInReach(resource) < Math.min(batchesToGo, batchesKeptOnHand))
    .map(({ resource, adviceToBring }) => ({
      isOut: batchesInReach(resource) < 1,
      advice: adviceToBring(state, data, works, { achieved: storedOnIsland(state, data, homeIslandId, resource), required: (perBatch[resource] ?? 0) * batchesKeptOnHand }),
    }));
  const isIdle = works.production?.inputsTakenForCurrentCycle !== true;
  const next = fetching.find(({ advice }) => advice.tone !== 'waiting') ?? (isIdle ? fetching.find(({ isOut }) => isOut) : undefined);
  return next?.advice ?? null;
}

/**
 * A home store holding the good that nothing can carry it to the works from.
 * Null if some can be fetched or there is none, or if a harbour can supply
 * the works: what the next ship lands there will get through.
 */
export function storeCutOffFrom(state: GameState, data: GameData, works: Building, resource: ResourceKind): Building | null {
  const holdsSome = (store: Building) => (store.storage[resource] ?? 0) >= 1;
  const stores = storehousesOf(state, data, homeIslandId);
  const getsThrough = stores.some((store) => (holdsSome(store) || store.kind === 'harbour') && canSupply(state, data, store, works));
  return getsThrough ? null : (stores.find(holdsSome) ?? null);
}

/** What there is of the good lies in a store no cart or train can fetch it from: say so, and offer what would carry it. */
export function adviceIfInputCutOff(
  state: GameState,
  data: GameData,
  works: Building,
  resource: ResourceKind,
  id: AdviceId,
  words: (goods: string, store: string, works: string) => string,
): Advice | null {
  const store = storeCutOffFrom(state, data, works, resource);
  if (store === null) {
    return null;
  }
  const text = words(resourceWords(data, resource), buildingName(state, data, store.id), buildingName(state, data, works.id));
  return withARoadBetween(state, data, problem(id, text, null, store.id), store, works);
}

/**
 * What the works holds, what is on carts, and what stands in stores that
 * carts or trains can bring it from. Goods across a river with no bridge and
 * no train do not count: they never arrive, so more must come another way.
 */
function withinReachOf(state: GameState, data: GameData, works: Building, resource: ResourceKind): number {
  const inStores = storehousesOf(state, data, homeIslandId)
    .filter((store) => canSupply(state, data, store, works))
    .reduce((total, store) => total + (store.storage[resource] ?? 0), 0);
  return inStores + (works.storage[resource] ?? 0) + goodsAboardCarts(state.carts, resource);
}

/** In the home island's buildings and on carts anywhere: what is on the road still arrives. */
function onHandAtHome(state: GameState, resource: ResourceKind): number {
  const inBuildings = Object.values(state.buildings)
    .filter((building) => building.islandId === homeIslandId)
    .reduce((total, building) => total + (building.storage[resource] ?? 0), 0);
  return inBuildings + goodsAboardCarts(state.carts, resource);
}

function adviceToWait(state: GameState, data: GameData, goal: WorksGoal, works: Building, progress: GoalProgress): Advice {
  return works.production?.stall === 'missingInputs'
    ? waiting(goal.idleAdviceId, goal.words.waitingForInputs(buildingName(state, data, works.id)), works.id)
    : waiting(goal.waitAdviceId, goal.words.waitForOutput(progress.achieved, progress.required), works.id);
}
