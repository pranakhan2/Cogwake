// The removeSeaRoute command: removes a sea or air route and its vessel.
// Everything comes back, as with any removal: what the vessel cost and the
// goods aboard go into the stores of the island its route was opened from
// (piled above the oldest storehouse's limit if they do not fit).

import type { GameData } from '../../game-data';
import { type CommandResult, type RemoveSeaRouteCommand, refused, succeeded } from '../commands/commandTypes';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { vesselOf } from './vessels';

export function removeSeaRoute(state: GameState, data: GameData, command: RemoveSeaRouteCommand): CommandResult {
  const seaRoute = state.seaRoutes[command.seaRouteId];
  if (seaRoute === undefined) {
    return refused('seaRouteNotFound');
  }
  const origin = state.buildings[seaRoute.originHarbourId];
  if (origin !== undefined) {
    storeOnIsland(state, data, origin.islandId, addAmounts(vesselOf(state, data, seaRoute).cost, seaRoute.ship.cargo));
  }
  delete state.seaRoutes[command.seaRouteId];
  return succeeded();
}
