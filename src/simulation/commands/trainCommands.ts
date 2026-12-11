// The train commands: buying, removing and refitting trains, setting a
// train's overrides and the loop's direction. Trains are bought, refitted
// and removed at once, paid for from and refunded into the island's
// storehouses. Goods and passengers that no longer fit are put into storage
// or set down idle (see trains/trainsOffTrack).

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { setCirculation } from '../railway/loopCirculation';
import { buyTrain, removeTrain } from '../railway/trainPurchase';
import { refitTrain } from '../railway/trainRefit';
import { findTrain } from '../trains/trainLookup';
import { settleTrainTakenOff, shedWhatNoLongerFits } from '../trains/trainsOffTrack';
import { issueRailwayIdFor } from '../works/worksSystem';
import type {
  BuyTrainCommand,
  CommandResult,
  RemoveTrainCommand,
  SetLoopDirectionCommand,
  SetTrainOverridesCommand,
  SetTrainWagonsCommand,
} from './commandTypes';
import { refused, refusedWith, succeeded } from './commandTypes';
import { previewTrainPurchase, previewTrainRefit } from './railwayPreviews';

export function buyTrainCommand(state: GameState, data: GameData, command: BuyTrainCommand): CommandResult {
  const railway = state.railways[command.islandId];
  if (railway === undefined) {
    return refused('noRailwayOnIsland');
  }
  const preview = previewTrainPurchase(state, data, command.islandId, command.wagons);
  if (preview.refusal !== null) {
    return refusedWith(preview.refusal);
  }
  const result = buyTrain(railway, command.wagons, data.railway, issueRailwayIdFor(state), command.nearTile);
  if (!result.bought) {
    return refusedWith({ reason: 'trainNotBought', purchaseRefusal: result.refusal });
  }
  takeFromIslandStorage(state, data, command.islandId, result.cost);
  return succeeded(result.train.id);
}

export function removeTrainCommand(state: GameState, data: GameData, command: RemoveTrainCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  const removed = found === null ? null : removeTrain(found.railway, command.trainId, data.railway);
  if (found === null || removed === null) {
    return refused('trainNotFound');
  }
  settleTrainTakenOff(state, data, found.railway, removed.train, removed.refund);
  return succeeded();
}

export function setTrainWagonsCommand(state: GameState, data: GameData, command: SetTrainWagonsCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  if (found === null) {
    return refused('trainNotFound');
  }
  const preview = previewTrainRefit(state, data, command.trainId, command.wagons);
  if (preview.refusal !== null) {
    return refusedWith(preview.refusal);
  }
  const result = refitTrain(found.railway, command.trainId, command.wagons, data.railway);
  if (!result.refitted) {
    return result.refusal === 'noSuchTrain' ? refused('trainNotFound') : refusedWith({ reason: 'trainNotBought', purchaseRefusal: result.refusal });
  }
  takeFromIslandStorage(state, data, found.railway.islandId, result.extraCost);
  storeOnIsland(state, data, found.railway.islandId, result.refund);
  shedWhatNoLongerFits(state, data, found.railway, result.train);
  return succeeded();
}

export function setTrainOverridesCommand(state: GameState, data: GameData, command: SetTrainOverridesCommand): CommandResult {
  const found = findTrain(state, command.trainId);
  if (found === null) {
    return refused('trainNotFound');
  }
  const overrides = command.overrides;
  found.train.overrides = {
    skippedStationIds: overrides.skippedStationIds.filter((stationId) => found.railway.stations[stationId] !== undefined),
    servesBranches: overrides.servesBranches,
    service: overrides.service,
    stationCargoOrders: Object.fromEntries(
      Object.entries(overrides.stationCargoOrders)
        .filter(([stationId]) => found.railway.stations[stationId] !== undefined)
        .map(([stationId, orders]) => [stationId, { mustLoad: [...orders.mustLoad], mustNotLoad: [...orders.mustNotLoad], leaveAboard: [...orders.leaveAboard] }]),
    ),
  };
  shedWhatNoLongerFits(state, data, found.railway, found.train);
  return succeeded();
}

export function setLoopDirectionCommand(state: GameState, data: GameData, command: SetLoopDirectionCommand): CommandResult {
  const railway = state.railways[command.islandId];
  if (railway === undefined) {
    return refused('noRailwayOnIsland');
  }
  return setCirculation(railway, command.circulation, data.railway) ? succeeded() : refused('notALoop');
}
