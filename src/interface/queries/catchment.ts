// Catchment as the inspection panel describes it: which buildings a station,
// depot or harbour reaches, and which ones reach a given building. Uses the
// same rule as the simulation: same island, Chebyshev distance within the
// server's catchment radius.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, type Building, type GameState } from '../../simulation';

export function buildingsWithinCatchmentOf(state: GameState, data: GameData, server: Building): Building[] {
  const radius = data.buildings[server.kind].catchmentRadiusTiles;
  if (radius === null) {
    return [];
  }
  return Object.values(state.buildings).filter(
    (other) =>
      other.id !== server.id &&
      other.islandId === server.islandId &&
      chebyshevDistanceTiles(other.tile, server.tile) <= radius,
  );
}

/** Stations, depots and harbours whose catchment covers `served`, nearest first. */
export function buildingsServing(state: GameState, data: GameData, served: Building): Building[] {
  const distanceTo = (server: Building) => chebyshevDistanceTiles(server.tile, served.tile);
  return Object.values(state.buildings)
    .filter((server) => {
      const radius = data.buildings[server.kind].catchmentRadiusTiles;
      return server.id !== served.id && radius !== null && server.islandId === served.islandId && distanceTo(server) <= radius;
    })
    .sort((first, second) => distanceTo(first) - distanceTo(second));
}
