// Which stations, depots and harbours serve a building: those on the same
// island whose catchment radius (Chebyshev distance) covers its tile. A
// construction site serves nothing until it is complete.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { trainLinesStoppingAt } from '../transport/transportQueries';
import { chebyshevDistanceTiles } from '../world/tileMap';
import type { Building } from './buildingState';
import { isComplete } from './constructionSites';

/** Serving buildings nearest first; equally near ones oldest first. */
export function buildingsServing(state: GameState, data: GameData, served: Building): Building[] {
  const distanceTo = (server: Building) => chebyshevDistanceTiles(server.tile, served.tile);
  return Object.values(state.buildings)
    .filter((server) => {
      const radius = data.buildings[server.kind].catchmentRadiusTiles;
      const isOtherBuildingOnSameIsland = server.id !== served.id && server.islandId === served.islandId;
      return isOtherBuildingOnSameIsland && isComplete(server) && radius !== null && distanceTo(server) <= radius;
    })
    .sort((first, second) => distanceTo(first) - distanceTo(second));
}

export function isStorehouse(data: GameData, building: Building): boolean {
  return data.buildings[building.kind].isStorehouse;
}

/** A station only takes goods away if a train calls there to carry them on. */
export function isStationWithTrainService(state: GameState, building: Building): boolean {
  return building.kind === 'station' && trainLinesStoppingAt(state, building.id).length > 0;
}
