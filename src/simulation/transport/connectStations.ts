// The connectStations command.
//
// STUB for the transport developer: the signature is final, the body is not.
// Creates a train line between two stations, or extends a line whose end stop
// is `fromStationId`, as described on ConnectStationsCommand. Must route track
// over land tiles of one island (edge steps only, avoiding other buildings),
// add TrackSegments, and give a new line its train stopped at the first stop.
// Succeeds with the train line id.

import type { GameData } from '../../game-data';
import { type CommandResult, type ConnectStationsCommand, refused } from '../commands/commandTypes';
import type { GameState } from '../GameState';

export function connectStations(_state: GameState, _data: GameData, _command: ConnectStationsCommand): CommandResult {
  return refused('notYetImplemented');
}
