// Puts a new building on the map. Validation and payment are the caller's job
// (see commands/placeBuilding); this only records the building in the state.
//
// A placed building starts as a construction site (`openConstructionSite`)
// and becomes a working building when its work is done (see
// economy/constructionSystem). `constructBuilding` puts up a complete
// building at once, for the starting depot of a new game.

import type { BuildingKind, GameData } from '../../game-data';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import { moveResidentsIn } from '../population/housing';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { Building, ConstructionState, HousingState, ProductionState } from './buildingState';

/** A complete, working building, standing at once. */
export function constructBuilding(
  state: GameState,
  data: GameData,
  kind: BuildingKind,
  coordinate: TileCoordinate,
): Building {
  const building = putOnMap(state, data, kind, coordinate, null);
  bringIntoUse(state, data, building);
  return building;
}

/** A construction site for the building: paid for, standing, but providing nothing until built. */
export function openConstructionSite(
  state: GameState,
  data: GameData,
  kind: BuildingKind,
  coordinate: TileCoordinate,
): Building {
  return putOnMap(state, data, kind, coordinate, newConstruction(data, kind));
}

/** What a finished building does the moment it is complete: a cottage's residents move in. */
export function bringIntoUse(state: GameState, data: GameData, building: Building): void {
  const housing = data.buildings[building.kind].housing;
  if (housing !== null) {
    moveResidentsIn(state, building, housing.residentCount);
  }
}

function putOnMap(
  state: GameState,
  data: GameData,
  kind: BuildingKind,
  coordinate: TileCoordinate,
  construction: ConstructionState | null,
): Building {
  const tile = tileAt(state.map, coordinate);
  if (tile === null || tile.islandId === null) {
    throw new Error(`Cannot construct a ${kind} off land at ${coordinate.column},${coordinate.row}`);
  }
  const definition = data.buildings[kind];
  const building: Building = {
    id: issueEntityId(state, 'building'),
    kind,
    tile: { column: coordinate.column, row: coordinate.row },
    islandId: tile.islandId,
    storage: {},
    assignedWorkerIds: [],
    production: definition.production === null ? null : createIdleProduction(),
    housing: definition.housing === null ? null : createEmptyHousing(),
    construction,
  };
  state.buildings[building.id] = building;
  tile.buildingId = building.id;
  return building;
}

function newConstruction(data: GameData, kind: BuildingKind): ConstructionState {
  return { workDoneSeconds: 0, workRequiredSeconds: data.buildings[kind].constructionWorkSeconds, builderWorkerIds: [] };
}

function createIdleProduction(): ProductionState {
  return { progressSeconds: 0, inputsTakenForCurrentCycle: false, completedCycles: 0, stall: 'noWorkersOnSite' };
}

/** Residents arrive with an empty pantry; the food system feeds them once food is delivered. */
function createEmptyHousing(): HousingState {
  return { residentWorkerIds: [], fedSecondsRemaining: 0, residentsAreFed: false };
}
