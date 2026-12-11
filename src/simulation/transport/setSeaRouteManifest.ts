// The setSeaRouteManifest command.
//
// STUB for the transport developer: the signature is final, the body is not.
// Replaces the manifest (the goods the ship loads) for one direction of a sea route.

import type { GameData } from '../../game-data';
import { type CommandResult, type SetSeaRouteManifestCommand, refused } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function setSeaRouteManifest(_state: GameState, _data: GameData, _command: SetSeaRouteManifestCommand): CommandResult {
  return refused('notYetImplemented');
}
