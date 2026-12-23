// Three ways the home stores hold things back. When every storehouse is
// full of some good, trains and carts have nowhere to set it down: another
// depot by a far station gives them room. When only the storehouse at the end
// of a producer's road is full, far ones may still fetch its goods by long
// haul, but nothing comes in by the road: a depot beside the full one takes
// it. And each storehouse has only two
// carts: when a farm's food piles up because they cannot keep up, a road
// to it speeds them up threefold.

import type { GameData, ResourceKind } from '../../game-data';
import { suggestRoadFor, type Building, type GameState } from '../../simulation';
import { collectingHubs } from '../queries/cartService';
import { buildingName } from '../queries/names';
import { guidanceText, resourceWords } from '../text';
import { buildOrSaveUp, step, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { buildingsOfKind, homeIslandId, mainStorehouseOf, stationsOn, storehousesOf } from './islandFacts';
import { isRoadKeepingClear, roadGroundKeepingClear } from './keptClear';
import { adviceToLayRoad, worksUnderWay } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';
import { isBeyondCartReach } from './travelReach';

/** Stores this full leave carts and trains so little room that another depot is worth its cost. */
const nearlyFullFraction = 0.95;

/** Another depot beside a station the first depot's carts do not reach (or any station), when the stores are full; otherwise null. */
export function adviceWhenStoresAreFull(state: GameState, data: GameData): Advice | null {
  const storehouses = storehousesOf(state, data, homeIslandId).filter((storehouse) => storehouse.construction === null);
  const depot = mainStorehouseOf(state, data, homeIslandId);
  const isFullOf = (resource: ResourceKind) =>
    storehouses.every((storehouse) => isNearlyFull(storehouse.storage[resource], data.buildings[storehouse.kind].storageCapacityPerResource));
  if (depot === null || storehouses.length === 0 || isDepotRising(state) || !data.resourceKinds.some(isFullOf)) {
    return null;
  }
  const stations = stationsOn(state, homeIslandId);
  const station = stations.find((candidate) => isBeyondCartReach(state, data, depot.tile, candidate.tile)) ?? stations[0];
  if (station === undefined) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'depot', islandId: homeIslandId, purpose: { kind: 'collectedBy', hubIds: [station.id] } };
  return buildOrSaveUp(state, data, step('storesFull', guidanceText.storesFull, action));
}

/** Another depot at the end of a producer's road, when the storehouses its road leads to are full of its goods; otherwise null. */
export function adviceWhenRoadEndsAtFullStores(state: GameState, data: GameData, roadProducers: readonly Building[]): Advice | null {
  if (isDepotRising(state)) {
    return null;
  }
  for (const producer of roadProducers) {
    const storehouses = collectingHubs(state, data, producer).filter((entry) => entry.hub.role === 'storehouse');
    const outputs = Object.keys(data.buildings[producer.kind].production?.outputs ?? {}) as ResourceKind[];
    const goods = outputs.find((resource) => storehouses.every((entry) => isNearlyFull(entry.hub.storage[resource], entry.hub.capacityPerResource)));
    const [nearest] = storehouses;
    if (nearest === undefined || goods === undefined) {
      continue;
    }
    const action: BuildAction = { kind: 'build', buildingKind: 'depot', islandId: producer.islandId, purpose: { kind: 'servedByTheRoadOf', producerId: producer.id, near: nearest.hub.tile } };
    if (suggestedSites(state, data, action).length > 0) {
      const text = guidanceText.roadEndsAtFullStores(buildingName(state, data, producer.id), resourceWords(data, goods));
      return buildOrSaveUp(state, data, step('storesFull', text, action));
    }
  }
  return null;
}

function isNearlyFull(amount: number | undefined, capacity: number): boolean {
  return (amount ?? 0) >= nearlyFullFraction * capacity;
}

function isDepotRising(state: GameState): boolean {
  return buildingsOfKind(state, homeIslandId, 'depot').some((building) => building.construction !== null);
}

/**
 * A road to a farm whose food piles up while a storehouse or station with
 * room collects it: carts run faster on a road, so the same carts keep up.
 * Null when no farm is held up, or no road would shorten the trip.
 */
export function adviceWhenCartsCannotKeepUp(state: GameState, data: GameData): Advice | null {
  if (worksUnderWay(state, homeIslandId, ['road']).length > 0) {
    return null;
  }
  for (const farm of buildingsOfKind(state, homeIslandId, 'farm')) {
    const [collector] = collectingHubs(state, data, farm);
    const hasRoom = collector !== undefined && !isNearlyFull(collector.hub.storage.food, collector.hub.capacityPerResource);
    const road = suggestRoadFor(state, data, farm.id, roadGroundKeepingClear(state, data));
    if (farm.production?.stall !== 'outputStorageFull' || !hasRoom || road === null || !road.shortensTrip || !isRoadKeepingClear(state, data, road.routeTiles)) {
      continue;
    }
    const advice = step('cartsBusy', guidanceText.cartsBusy(buildingName(state, data, farm.id), roadSpeedupOf(data)), { kind: 'layRoad', drawnTiles: road.routeTiles }, farm.id);
    const laying = adviceToLayRoad(state, data, advice, road.routeTiles);
    if (laying !== null) {
      return laying;
    }
  }
  return null;
}

/** How many times faster carts go on a road than over open ground, rounded. */
function roadSpeedupOf(data: GameData): number {
  const pace = data.roads.carts.pace;
  return Math.round(pace.onRoadTilesPerSecond / pace.offRoadTilesPerSecond);
}
