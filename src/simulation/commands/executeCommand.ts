// Routes each command to the function that carries it out.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { connectStations } from '../transport/connectStations';
import { createSeaRoute } from '../transport/createSeaRoute';
import { removeSeaRoute } from '../transport/removeSeaRoute';
import { removeTrainLine } from '../transport/removeTrainLine';
import { setSeaRouteManifest } from '../transport/setSeaRouteManifest';
import type { Command, CommandResult } from './commandTypes';
import { demolishBuilding } from './demolishBuilding';
import { placeBuilding } from './placeBuilding';

export function executeCommand(state: GameState, data: GameData, command: Command): CommandResult {
  switch (command.kind) {
    case 'placeBuilding':
      return placeBuilding(state, data, command);
    case 'demolishBuilding':
      return demolishBuilding(state, data, command);
    case 'connectStations':
      return connectStations(state, data, command);
    case 'removeTrainLine':
      return removeTrainLine(state, data, command);
    case 'createSeaRoute':
      return createSeaRoute(state, data, command);
    case 'removeSeaRoute':
      return removeSeaRoute(state, data, command);
    case 'setSeaRouteManifest':
      return setSeaRouteManifest(state, data, command);
  }
}
