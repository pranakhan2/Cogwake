// Routes each command to the function that carries it out.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { createSeaRoute } from '../shipping/createSeaRoute';
import { removeSeaRoute } from '../shipping/removeSeaRoute';
import { setSeaRouteManifest } from '../shipping/setSeaRouteManifest';
import type { Command, CommandResult } from './commandTypes';
import { demolishBuilding } from './demolishBuilding';
import { placeBuilding } from './placeBuilding';
import { cancelWorksCommand, layRoadCommand, removeRoadCommand } from './roadCommands';
import { placeStationCommand, removeStationCommand } from './stationCommands';
import { layTrackCommand, removeTrackCommand } from './trackCommands';
import {
  buyTrainCommand,
  removeTrainCommand,
  setLoopDirectionCommand,
  setTrainOverridesCommand,
  setTrainWagonsCommand,
} from './trainCommands';

export function executeCommand(state: GameState, data: GameData, command: Command): CommandResult {
  switch (command.kind) {
    case 'placeBuilding':
      return placeBuilding(state, data, command);
    case 'demolishBuilding':
      return demolishBuilding(state, data, command);
    case 'layTrack':
      return layTrackCommand(state, data, command);
    case 'removeTrack':
      return removeTrackCommand(state, data, command);
    case 'placeStation':
      return placeStationCommand(state, data, command);
    case 'removeStation':
      return removeStationCommand(state, data, command);
    case 'buyTrain':
      return buyTrainCommand(state, data, command);
    case 'removeTrain':
      return removeTrainCommand(state, data, command);
    case 'setTrainWagons':
      return setTrainWagonsCommand(state, data, command);
    case 'setTrainOverrides':
      return setTrainOverridesCommand(state, data, command);
    case 'setLoopDirection':
      return setLoopDirectionCommand(state, data, command);
    case 'layRoad':
      return layRoadCommand(state, data, command);
    case 'removeRoad':
      return removeRoadCommand(state, data, command);
    case 'cancelWorks':
      return cancelWorksCommand(state, data, command);
    case 'createSeaRoute':
      return createSeaRoute(state, data, command);
    case 'removeSeaRoute':
      return removeSeaRoute(state, data, command);
    case 'setSeaRouteManifest':
      return setSeaRouteManifest(state, data, command);
  }
}
