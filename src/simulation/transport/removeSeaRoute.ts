// The removeSeaRoute command: removes a sea route and its ship. Cargo aboard
// is lost: it is at sea, bound for another island, with no storehouse to fall
// back on.

import type { GameData } from '../../game-data';
import { type CommandResult, type RemoveSeaRouteCommand, refused, succeeded } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function removeSeaRoute(state: GameState, _data: GameData, command: RemoveSeaRouteCommand): CommandResult {
  if (state.seaRoutes[command.seaRouteId] === undefined) {
    return refused('seaRouteNotFound');
  }
  delete state.seaRoutes[command.seaRouteId];
  return succeeded();
}
