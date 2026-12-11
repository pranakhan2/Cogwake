// Puts a new building on the map. Validation and payment are the caller's job
// (see commands/placeBuilding); this only records the building in the state.

import type { BuildingKind, GameData } from '../../game-data';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import { moveResidentsIn } from '../population/housing';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { Building, HousingState, ProductionState } from './buildingState';

export function constructBuilding(
  state: GameState,
  data: GameData,
  kind: BuildingKind,
  coordinate: TileCoordinate,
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
    construction: null,
  };
  state.buildings[building.id] = building;
  tile.buildingId = building.id;
  if (definition.housing !== null) {
    moveResidentsIn(state, building, definition.housing.residentCount);
  }
  return building;
}

function createIdleProduction(): ProductionState {
  return { progressSeconds: 0, inputsTakenForCurrentCycle: false, completedCycles: 0, stall: 'noWorkersOnSite' };
}

/** Residents arrive with an empty pantry; the food system feeds them once food is delivered. */
function createEmptyHousing(): HousingState {
  return { residentWorkerIds: [], fedSecondsRemaining: 0, residentsAreFed: false };
}
