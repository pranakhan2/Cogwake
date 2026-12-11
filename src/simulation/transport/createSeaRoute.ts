// The createSeaRoute command.
//
// STUB for the transport developer: the signature is final, the body is not.
// Creates a sea route between harbours on different islands: finds an ocean
// path between the ocean tiles beside each harbour, and gives it a ship docked
// at the origin with empty manifests. Succeeds with the sea route id.

import type { GameData } from '../../game-data';
import { type CommandResult, type CreateSeaRouteCommand, refused } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function createSeaRoute(_state: GameState, _data: GameData, _command: CreateSeaRouteCommand): CommandResult {
  return refused('notYetImplemented');
}
