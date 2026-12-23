// The facts about an island the goal guidance reasons with: which buildings
// of a kind stand there, whether a producer's goods are collected, whether
// anyone works there, whether the land in its reach is worked out, which
// cottages are hungry with no food in reach, and the island's railway. Every answer uses the simulation's own rules,
// through the same queries the inspection panel uses.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import {
  foodHeldIn,
  islandIdFor,
  islandStorageTotals,
  nearestStorehouseByCart,
  hasGoodsService,
  storehousesOnIsland,
  type Building,
  type GameState,
  type IslandId,
  type LoopRailway,
  type LoopStation,
} from '../../simulation';
import { isCollected, stationsServing } from '../queries/cartService';
import { foodSourcesWithinWalk } from '../queries/foodSupply';

export { isCollected } from '../queries/cartService';

export const homeIslandId = islandIdFor('home');
export const ironIslandId = islandIdFor('iron');
export const coalIslandId = islandIdFor('coal');
export const clayShoalsId = islandIdFor('clay');
export const copperIslandId = islandIdFor('copper');
export const skyIslandId = islandIdFor('sky');

/** The mine or pit each island is settled for; none on the home island, which makes a bit of everything. */
const mineByIslandId: Readonly<Record<IslandId, BuildingKind>> = {
  [ironIslandId]: 'ironMine',
  [coalIslandId]: 'coalMine',
  [clayShoalsId]: 'clayPit',
  [copperIslandId]: 'copperMine',
  [skyIslandId]: 'crystalMine',
};

export function mineKindFor(islandId: IslandId): BuildingKind | null {
  return mineByIslandId[islandId] ?? null;
}

/** "the iron island", for the middle of a sentence. */
export function theIslandWords(state: GameState, islandId: IslandId): string {
  return `the ${(state.islands[islandId]?.name ?? 'island').toLowerCase()}`;
}

/** Buildings of the kind on the island, oldest first. */
export function buildingsOfKind(state: GameState, islandId: IslandId, kind: BuildingKind): Building[] {
  return Object.values(state.buildings).filter((building) => building.kind === kind && building.islandId === islandId);
}

/** The island's homes, cottages and townhouses, finished or not, oldest first. */
export function homesOn(state: GameState, islandId: IslandId): Building[] {
  return Object.values(state.buildings).filter((building) => building.housing !== null && building.islandId === islandId);
}

/** Beds in a home, taken or not. */
export function bedsIn(data: GameData, home: Building): number {
  return data.buildings[home.kind].housing?.residentCount ?? 0;
}

export function storehousesOf(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return storehousesOnIsland(state, data, islandId);
}

/** The island's first dock, for ships or airships: where its goods come and go. */
export function dockOn(state: GameState, data: GameData, islandId: IslandId): Building | undefined {
  return storehousesOf(state, data, islandId).find((storehouse) => data.buildings[storehouse.kind].berths !== undefined);
}

/** What to call whatever carries the island's goods over the sea: it is an airship where there is only an airship's dock. */
export function vesselServing(state: GameState, data: GameData, islandId: IslandId): 'ship' | 'airship' {
  const dock = dockOn(state, data, islandId);
  return dock !== undefined && data.buildings[dock.kind].berths === 'airship' ? 'airship' : 'ship';
}

/** The island's first storehouse: the home depot, or the first harbour or airship dock on another island. */
export function mainStorehouseOf(state: GameState, data: GameData, islandId: IslandId): Building | null {
  return storehousesOf(state, data, islandId)[0] ?? null;
}

export function storedOnIsland(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind): number {
  return islandStorageTotals(state, data, islandId)[resource] ?? 0;
}

/** Food of every kind in the island's storehouses: fish fills a pantry as well as bread. */
export function foodStoredOn(state: GameState, data: GameData, islandId: IslandId): number {
  return foodHeldIn(islandStorageTotals(state, data, islandId), data);
}

export function hasWorkersAssigned(producer: Building): boolean {
  return producer.assignedWorkerIds.length > 0;
}

/** Producers of the kind whose goods are collected, who have someone to make them and land left to work. */
export function workingProducers(state: GameState, data: GameData, islandId: IslandId, kind: BuildingKind): Building[] {
  return buildingsOfKind(state, islandId, kind).filter((producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer) && !hasWorkedOutItsLand(state, producer));
}

/**
 * A producer with less than a batch left on the land in its reach (it has
 * stripped it, or track, roads and buildings cover it): it waits on
 * regrowth, if anything is left to grow, so another is wanted elsewhere.
 */
export function hasWorkedOutItsLand(state: GameState, producer: Building): boolean {
  return producer.production?.stall === 'nothingLeftToHarvest' || state.naturalResources.producers[producer.id]?.pace === 0;
}

/** Producer kinds that make the resource, such as the lumber camp for wood. */
export function producerKindsOf(data: GameData, resource: ResourceKind): BuildingKind[] {
  return data.buildingKinds.filter((kind) => (data.buildings[kind].production?.outputs[resource] ?? 0) > 0);
}

/**
 * A cottage whose residents are hungry and who cannot walk to any depot,
 * harbour or station, finished or still being built (one going up nearby
 * will feed them), and to whose pantry no cart can bring food from the
 * stores either. A cottage still under construction has nobody to feed.
 */
export function isHungryWithNoFoodInReach(state: GameState, data: GameData, cottage: Building): boolean {
  const hasResidents = (cottage.housing?.residentWorkerIds.length ?? 0) > 0;
  return (
    hasResidents &&
    cottage.housing?.residentsAreFed === false &&
    foodSourcesWithinWalk(state, data, cottage, 'evenIfUnfinished').length === 0 &&
    !canGetFoodByCart(state, data, cottage)
  );
}

/**
 * Whether carts can long-haul food from the stores to the cottage's pantry:
 * a storehouse on its island reaches it by cart, however far, and the
 * island has food in store.
 */
export function canGetFoodByCart(state: GameState, data: GameData, cottage: Building): boolean {
  return nearestStorehouseByCart(state, data, cottage.id) !== null && foodStoredOn(state, data, cottage.islandId) >= 1;
}

export function workersHousedOn(state: GameState, islandId: IslandId): number {
  return Object.values(state.workers).filter((worker) => worker.islandId === islandId).length;
}

/** The island's railway, once anything of it exists. */
export function railwayOn(state: GameState, islandId: IslandId): LoopRailway | null {
  return state.railways[islandId] ?? null;
}

export function stationsOn(state: GameState, islandId: IslandId): LoopStation[] {
  return Object.values(railwayOn(state, islandId)?.stations ?? {});
}

export function trainCountOn(state: GameState, islandId: IslandId): number {
  return Object.keys(railwayOn(state, islandId)?.trains ?? {}).length;
}

/** A station whose carts reach the building, on a railway whose goods trains call at every station; or null. */
export function servedStationFor(state: GameState, data: GameData, building: Building): LoopStation | null {
  const railway = railwayOn(state, building.islandId);
  if (railway === null) {
    return null;
  }
  if (!hasGoodsService(railway, data.railway)) {
    return null;
  }
  const entry = stationsServing(state, data, building.id).find((serving) => railway.stations[serving.hub.id] !== undefined);
  return entry === undefined ? null : (railway.stations[entry.hub.id] ?? null);
}
