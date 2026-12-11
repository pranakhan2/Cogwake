// The removeSeaRoute command.
//
// STUB for the transport developer: the signature is final, the body is not.
// Removes a sea route and its ship; cargo aboard is lost.

import type { GameData } from '../../game-data';
import { type CommandResult, type RemoveSeaRouteCommand, refused } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function removeSeaRoute(_state: GameState, _data: GameData, _command: RemoveSeaRouteCommand): CommandResult {
  return refused('notYetImplemented');
}
