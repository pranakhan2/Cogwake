// The removeTrainLine command.
//
// STUB for the transport developer: the signature is final, the body is not.
// Removes a train line, its track segments and its train. Passengers aboard
// and workers waiting for or walking to this line must be set idle so the
// commuting system can send them home.

import type { GameData } from '../../game-data';
import { type CommandResult, type RemoveTrainLineCommand, refused } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function removeTrainLine(_state: GameState, _data: GameData, _command: RemoveTrainLineCommand): CommandResult {
  return refused('notYetImplemented');
}
