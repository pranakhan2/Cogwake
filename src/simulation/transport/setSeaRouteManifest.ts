// The setSeaRouteManifest command: replaces the goods the ship loads when it
// leaves in one direction. Each resource is listed once, in the order chosen;
// an empty list means the ship sails that way empty.

import type { GameData } from '../../game-data';
import { type CommandResult, type SetSeaRouteManifestCommand, refused, succeeded } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function setSeaRouteManifest(
  state: GameState,
  _data: GameData,
  command: SetSeaRouteManifestCommand,
): CommandResult {
  const seaRoute = state.seaRoutes[command.seaRouteId];
  if (seaRoute === undefined) {
    return refused('seaRouteNotFound');
  }
  seaRoute.manifests[command.direction] = [...new Set(command.resources)];
  return succeeded();
}
