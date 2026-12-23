// Production system: advances every complete producer that has workers on site
// (activity 'atWork' at it). Each tick adds tickSeconds × (workers on site ÷
// worker posts), slowed by hungryWorkSpeedFactor for hungry workers, to
// production.progressSeconds. Takes a cycle's inputs from the building's own
// storage when the cycle starts and stores the outputs when it completes;
// records production.stall when it cannot proceed.
//
// Each worker on site contributes their own share, so a fed and a hungry
// worker together work at (1 + hungryWorkSpeedFactor) ÷ posts. One who lives
// within hearing of the town clock works a little quicker (see landmarks).
//
// A cycle starts only if its outputs will fit, counting goods a cart is
// already on its way to fetch as gone, so a producer whose store holds less
// than two cycles' output (a farm) works on while the cart comes instead of
// standing idle for every round trip. If the cart has not come by the end of
// the cycle, the finished goods wait in the cycle until there is room, so
// they are never lost.
//
// A producer that harvests the land (lumber camp, quarry, farm, iron mine)
// also works only as fast as the land in its working area allows (its
// harvest pace, see naturalResources): slower as the stock runs low, and
// not at all with less than one batch left in reach.

import type { GameData, ProductionRecipe, ResourceKind } from '../../game-data';
import { promisedFrom } from '../roads/cartService';
import type { GameState } from '../GameState';
import { harvestPaceOf } from '../naturalResources/naturalResourceSystem';
import { secondsPerTick } from '../SimulationSystem';
import type { Worker } from '../population/workerState';
import type { Building, ProductionStall, ProductionState } from './buildingState';
import { freeSpaceFor, storeInBuilding, takeFromBuilding } from './buildingStorage';
import { isComplete } from './constructionSites';
import { workHurryAt } from './landmarks';
import { covers, positiveEntriesOf } from './resourceAmounts';

/** Absorbs floating-point error so a 15-second cycle takes exactly 150 ticks of 0.1 s. */
const cycleCompletionTolerance = 1e-9;

export function advanceProduction(state: GameState, data: GameData): void {
  for (const building of Object.values(state.buildings)) {
    const recipe = data.buildings[building.kind].production;
    if (building.production !== null && recipe !== null && isComplete(building)) {
      advanceProducer(state, data, building, building.production, recipe);
    }
  }
}

/** Workers whose workplace this is and who are at work there right now. */
export function workersOnSite(state: GameState, workplace: Building): Worker[] {
  return workplace.assignedWorkerIds
    .map((workerId) => state.workers[workerId])
    .filter(
      (worker): worker is Worker =>
        worker !== undefined && worker.workplaceId === workplace.id && worker.activity.kind === 'atWork',
    );
}

/** 1 for a worker whose cottage is fed, hungryWorkSpeedFactor for one whose cottage is not; a landmark in hearing of it quickens either. */
export function workSpeedOf(state: GameState, data: GameData, worker: Worker): number {
  const home = state.buildings[worker.homeId];
  const speedAsFed = home?.housing?.residentsAreFed === true ? 1 : data.workers.hungryWorkSpeedFactor;
  return home === undefined ? speedAsFed : speedAsFed * (1 + workHurryAt(state, data, home));
}

function advanceProducer(
  state: GameState,
  data: GameData,
  building: Building,
  production: ProductionState,
  recipe: ProductionRecipe,
): void {
  const stall = findStall(state, data, building, production, recipe);
  production.stall = stall;
  if (stall !== null) {
    return;
  }
  if (!production.inputsTakenForCurrentCycle) {
    takeInputs(building, recipe);
    production.inputsTakenForCurrentCycle = true;
  }
  production.progressSeconds = Math.min(recipe.cycleSeconds, production.progressSeconds + secondsPerTick(data) * staffedShare(state, data, building) * harvestPaceOf(state, building));
  if (production.progressSeconds + cycleCompletionTolerance >= recipe.cycleSeconds && outputsWouldFit(data, building, recipe, () => 0)) {
    completeCycle(data, building, production, recipe);
  }
}

/** Why the producer cannot work this tick, checked in the order the player should fix them. */
function findStall(
  state: GameState,
  data: GameData,
  building: Building,
  production: ProductionState,
  recipe: ProductionRecipe,
): ProductionStall | null {
  if (workersOnSite(state, building).length === 0) {
    return 'noWorkersOnSite';
  }
  const isFinished = production.progressSeconds + cycleCompletionTolerance >= recipe.cycleSeconds;
  const fetchedSoon = (resource: ResourceKind) => (isFinished ? 0 : promisedFrom(state.carts, building.id, resource));
  if (!outputsWouldFit(data, building, recipe, fetchedSoon)) {
    return 'outputStorageFull';
  }
  if (!production.inputsTakenForCurrentCycle && !covers(building.storage, recipe.inputs)) {
    return 'missingInputs';
  }
  if (!isFinished && harvestPaceOf(state, building) <= 0) {
    return 'nothingLeftToHarvest';
  }
  return null;
}

/** Filled posts as a share of all posts, each worker counted at their work speed. */
function staffedShare(state: GameState, data: GameData, building: Building): number {
  const workerPosts = data.buildings[building.kind].workerPosts;
  if (workerPosts === 0) {
    return 0;
  }
  const atTheirPosts = workersOnSite(state, building).slice(0, workerPosts);
  return atTheirPosts.reduce((total, worker) => total + workSpeedOf(state, data, worker), 0) / workerPosts;
}

/** Whether the outputs fit in the store, counting `fetchedSoon` of each good as already gone. */
function outputsWouldFit(data: GameData, building: Building, recipe: ProductionRecipe, fetchedSoon: (resource: ResourceKind) => number): boolean {
  return positiveEntriesOf(recipe.outputs).every(
    ([resource, quantity]) => freeSpaceFor(building, resource, data) + fetchedSoon(resource) >= quantity,
  );
}

function takeInputs(building: Building, recipe: ProductionRecipe): void {
  for (const [resource, quantity] of positiveEntriesOf(recipe.inputs)) {
    takeFromBuilding(building, resource, quantity);
  }
}

function completeCycle(
  data: GameData,
  building: Building,
  production: ProductionState,
  recipe: ProductionRecipe,
): void {
  storeInBuilding(building, recipe.outputs, data);
  production.progressSeconds = 0;
  production.inputsTakenForCurrentCycle = false;
  production.completedCycles += 1;
}
