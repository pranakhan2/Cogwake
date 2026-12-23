// The removeSeaRoute command: removes a sea route and its ship. Cargo aboard
// is lost: it is at sea, bound for another island, with no storehouse to fall
// back on. What the vessel itself cost comes back in full, to the island its
// route was opened from.

import type { GameData } from '../../game-data';
import { type CommandResult, type RemoveSeaRouteCommand, refused, succeeded } from '../commands/commandTypes';
import { storeOnIsland } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { vesselOf } from './vessels';

export function removeSeaRoute(state: GameState, data: GameData, command: RemoveSeaRouteCommand): CommandResult {
  const seaRoute = state.seaRoutes[command.seaRouteId];
  if (seaRoute === undefined) {
    return refused('seaRouteNotFound');
  }
  const origin = state.buildings[seaRoute.originHarbourId];
  if (origin !== undefined) {
    storeOnIsland(state, data, origin.islandId, vesselOf(state, data, seaRoute).cost);
  }
  delete state.seaRoutes[command.seaRouteId];
  return succeeded();
}
