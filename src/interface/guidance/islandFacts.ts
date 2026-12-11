// The facts about an island the goal guidance reasons with: which buildings
// of a kind stand there, whether a producer's goods are collected, whether
// anyone works there, which cottages are hungry with no food in reach.
// Every answer uses the simulation's own rules, through the same queries the
// inspection panel uses.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import {
  islandIdFor,
  islandStorageTotals,
  storehousesOnIsland,
  trainLinesStoppingAt,
  type Building,
  type GameState,
  type IslandId,
} from '../../simulation';
import { collectorsOf, stationsServing } from '../queries/catchment';
import { foodSourcesInReach } from '../queries/foodSupply';

export const homeIslandId = islandIdFor('home');
export const ironIslandId = islandIdFor('iron');

/** Buildings of the kind on the island, oldest first. */
export function buildingsOfKind(state: GameState, islandId: IslandId, kind: BuildingKind): Building[] {
  return Object.values(state.buildings).filter((building) => building.kind === kind && building.islandId === islandId);
}

export function storehousesOf(state: GameState, data: GameData, islandId: IslandId): Building[] {
  return storehousesOnIsland(state, data, islandId);
}

/** The island's first storehouse: the home depot, or the first harbour on another island. */
export function mainStorehouseOf(state: GameState, data: GameData, islandId: IslandId): Building | null {
  return storehousesOf(state, data, islandId)[0] ?? null;
}

export function storedOnIsland(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind): number {
  return islandStorageTotals(state, data, islandId)[resource] ?? 0;
}

/** A storehouse in reach, or a station in reach that a train calls at, takes the producer's goods away. */
export function isCollected(state: GameState, data: GameData, producer: Building): boolean {
  return collectorsOf(state, data, producer).length > 0;
}

export function hasWorkersAssigned(producer: Building): boolean {
  return producer.assignedWorkerIds.length > 0;
}

/** Producers of the kind whose goods are collected and who have someone to make them. */
export function workingProducers(state: GameState, data: GameData, islandId: IslandId, kind: BuildingKind): Building[] {
  return buildingsOfKind(state, islandId, kind).filter(
    (producer) => isCollected(state, data, producer) && hasWorkersAssigned(producer),
  );
}

/** Producer kinds that make the resource, such as the lumber camp for wood. */
export function producerKindsOf(data: GameData, resource: ResourceKind): BuildingKind[] {
  return data.buildingKinds.filter((kind) => (data.buildings[kind].production?.outputs[resource] ?? 0) > 0);
}

export function isStationOnALine(state: GameState, station: Building): boolean {
  return trainLinesStoppingAt(state, station.id).length > 0;
}

/**
 * A cottage whose residents are hungry and who cannot walk to any depot,
 * harbour or station, finished or still being built (one going up nearby
 * will feed them). A cottage still under construction has nobody to feed.
 */
export function isHungryWithNoFoodInReach(state: GameState, data: GameData, cottage: Building): boolean {
  const hasResidents = (cottage.housing?.residentWorkerIds.length ?? 0) > 0;
  return hasResidents && cottage.housing?.residentsAreFed === false && foodSourcesInReach(state, data, cottage, 'evenIfUnfinished').length === 0;
}

export function workersHousedOn(state: GameState, islandId: IslandId): number {
  return Object.values(state.workers).filter((worker) => worker.islandId === islandId).length;
}

/** A station that serves the building and is a stop of some line. */
export function stationOnLineServing(state: GameState, data: GameData, building: Building): Building | null {
  return stationsServing(state, data, building).find((station) => isStationOnALine(state, station)) ?? null;
}
